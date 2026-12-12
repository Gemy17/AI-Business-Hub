import { useState } from 'react'
import { ManagerCard } from '@/components/ManagerCard'
import { Check, ChevronDown, Copy } from 'lucide-react'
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
  const [more, setMore] = useState(false)
  return (
    <div className="mx-auto max-w-[720px] space-y-5">
      <section className="card p-6">
        <h3 className="text-[17px] font-semibold tracking-tightish">Put it on your website</h3>
        <p className="mt-1 text-[14.5px] text-muted">Copy this line and paste it into your site, just before <code className="rounded bg-subtle px-1 py-0.5 text-[13px]">&lt;/body&gt;</code>. That’s it. Any changes you make here show up on your site by themselves.</p>
        <Code text={code} copied={copied === 'line'} onCopy={() => copy(code, 'line')} />
        <button onClick={() => setMore(!more)} className="mt-4 inline-flex items-center gap-1 text-[14px] font-medium text-accent hover:underline">
          {more ? 'Show less' : 'Show more'}<ChevronDown className={`h-4 w-4 transition-transform ${more ? 'rotate-180' : ''}`} />
        </button>
      </section>
      <ManagerCard tool="tutorial" does={[
        'Checks every tour before you see it: is it the length you picked, the right number of things on each page, and every page you ticked.',
        'Makes sure it moves smoothly from page to page, points at the main thing on each page, and that the words match what it points at.',
        'Fixes what it can by itself, and tells you anything it couldn’t.',
      ]} cost="Uses no AI credits: it’s all built-in checks, like the rest of Tutorial AI." />
      {more && (
        <>
          <section className="card p-6">
            <h3 className="text-[15.5px] font-semibold">Where to paste it</h3>
            <div className="mt-3 grid grid-cols-2 gap-3 text-[13.5px]">
              {[
                ['Your own web app', 'Paste it into index.html before </body>. If you also use Support AI, put the two lines next to each other.'],
                ['WordPress', 'Use a plugin like “WPCode”: Code Snippets → Add Snippet → paste it → set it to the footer.'],
                ['Wix / Squarespace', 'Settings → Custom code (Wix) or Code Injection (Squarespace) → paste into the footer.'],
                ['Shopify', 'Online Store → Themes → Edit code → theme.liquid → paste before </body>.'],
              ].map(([t, d]) => <div key={t} className="rounded-xl border border-line p-3.5"><p className="font-semibold">{t}</p><p className="mt-1 text-muted">{d}</p></div>)}
            </div>
          </section>
          <section className="card p-6">
            <h3 className="text-[15.5px] font-semibold">Optional: for sites with logins</h3>
            <p className="mt-1 text-[14px] text-muted">It already works without this. If your developer runs this line after someone signs in, each person sees their tutorial only once, on any device{types.length ? ` (types: ${types.map((t) => `“${t}”`).join(', ')})` : ''}.</p>
            <Code text={identify} copied={copied === 'id'} onCopy={() => copy(identify, 'id')} />
            <p className="mt-3 text-[13.5px] text-muted">To let people watch it again, link to any page with <code className="rounded bg-subtle px-1 py-0.5 text-[12.5px]">?tutorial=start</code> on the end.</p>
          </section>
          <section className="card p-6">
            <h3 className="text-[15.5px] font-semibold">Your website</h3>
            <div className="mt-3 flex gap-2">
              <Input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="mywebsite.com.au" />
              <Button disabled={url.trim() === site.site_url || !url.trim()} onClick={saveUrl}>Save</Button>
            </div>
            {site.site_url && <p className="mt-2 text-[12.5px] text-muted">Tutorials show on {hostOf(site.site_url)} once the line is pasted in and published.</p>}
          </section>
        </>
      )}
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
