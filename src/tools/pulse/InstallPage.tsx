import { useState } from 'react'
import { Check, ChevronDown, Copy, Globe } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Switch } from '@/components/ui/Controls'
import { Input } from '@/components/ui/Input'
import { toast } from '@/components/ui/Toast'
import { ManagerCard } from '@/components/ManagerCard'
import { timeAgo } from '@/lib/cn'
import { useEffect } from 'react'
import { api, configOf, embedCode, hostOf, saveSite, useVp, type Features, type PulseSite } from './api'

/** The one line to paste into the website. */
export function InstallPage() {
  const site = useVp((s) => s.site)!
  const [copied, setCopied] = useState(false)
  const [more, setMore] = useState(false)
  const code = embedCode(site.public_key)
  const copy = async () => { await navigator.clipboard.writeText(code); setCopied(true); toast.success('Copied'); setTimeout(() => setCopied(false), 2000) }
  return (
    <div className="mx-auto max-w-[720px] space-y-5">
      <section className="card p-6">
        <h3 className="text-[17px] font-semibold tracking-tightish">Put it on your website</h3>
        <p className="mt-1 text-[14.5px] text-muted">Copy this line and paste it into your site, just before <code className="rounded bg-subtle px-1 py-0.5 text-[13px]">&lt;/body&gt;</code>. Changes you make here show up on your site by themselves.</p>
        <Code text={code} copied={copied} onCopy={copy} />
        <Seen />
        <button onClick={() => setMore(!more)} className="mt-4 inline-flex items-center gap-1 text-[14px] font-medium text-accent hover:underline">
          {more ? 'Show less' : 'Show more'}<ChevronDown className={`h-4 w-4 transition-transform ${more ? 'rotate-180' : ''}`} />
        </button>
        {more && (
          <div className="mt-4 space-y-3">
            <div className="grid grid-cols-2 gap-3 text-[13.5px]">
              {[
                ['Your own web app', 'Paste it into index.html before </body>. If you use Support AI or Tutorial AI too, put the lines next to each other.'],
                ['WordPress', 'Use a plugin like “WPCode”: Code Snippets → Add Snippet → paste it → set it to the footer.'],
                ['Wix / Squarespace', 'Settings → Custom code (Wix) or Code Injection (Squarespace) → paste into the footer.'],
                ['Shopify', 'Online Store → Themes → Edit code → theme.liquid → paste before </body>.'],
              ].map(([t, d]) => <div key={t} className="rounded-xl border border-line p-3.5"><p className="font-semibold">{t}</p><p className="mt-1 text-muted">{d}</p></div>)}
            </div>
            <p className="text-[13.5px] text-muted">Want to see it again after you’ve answered? Add <code className="rounded bg-subtle px-1 py-0.5 text-[12.5px]">?pulse=show</code> to the end of any page address on your site.</p>
          </div>
        )}
      </section>
    </div>
  )
}

function Seen() {
  const site = useVp((s) => s.site)!
  useEffect(() => { api<{ site: PulseSite }>('owner.site').then((r) => useVp.getState().set({ site: r.site })).catch(() => {}) }, [])
  if (!site.site_seen_at) return <p className="mt-3 flex items-center gap-2 text-[13.5px] text-muted"><Globe className="h-4 w-4" />Not seen on a website yet. It shows here once the line is published.</p>
  return <p className="mt-3 flex items-center gap-2 text-[13.5px] text-good"><Check className="h-4 w-4" />Running on {site.site_host}, last seen {timeAgo(site.site_seen_at)}</p>
}

/** On/off, the manager switch, the website and clearing results. */
export function SettingsPage() {
  const site = useVp((s) => s.site)!
  const [url, setUrl] = useState(site.site_url)
  const [confirm, setConfirm] = useState(false)
  const setLive = async (v: boolean) => { try { await saveSite({ live: v }); toast.success(v ? 'The pop-up is on' : 'The pop-up is off. Nobody sees it until you turn it back on.') } catch (e) { toast.error((e as Error).message) } }
  const saveUrl = async () => { try { await saveSite({ site_url: url.trim() }); toast.success('Saved') } catch (e) { toast.error((e as Error).message) } }
  const clear = async () => { try { await api('owner.clear'); setConfirm(false); toast.success('Results cleared') } catch (e) { toast.error((e as Error).message) } }
  return (
    <div className="mx-auto max-w-[720px] space-y-5">
      <section className="card flex items-center gap-4 p-6">
        <div className="flex-1">
          <h3 className="text-[17px] font-semibold tracking-tightish">Show the pop-up</h3>
          <p className="mt-0.5 text-[14px] text-muted">Turn it off any time without removing the line from your site.</p>
        </div>
        <Switch label="Show the pop-up" checked={site.live} onChange={setLive} />
      </section>
      <Extras />
      <ManagerCard tool="pulse" does={[
        'Checks the greeting, question and choices before they go live: short, clear, no repeats, and every choice goes somewhere useful.',
        'Checks the design is easy to read in your colours, and that it waits a moment before showing.',
        'Reads your results and suggests changes, like a new choice from what people type in “Other”.',
      ]} cost="Uses no AI credits: it’s all built-in checks, like the rest of Visitor Pulse." />
      <section className="card p-6">
        <h3 className="text-[15.5px] font-semibold">Your website</h3>
        <div className="mt-3 flex gap-2">
          <Input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="mywebsite.com.au" />
          <Button disabled={url.trim() === site.site_url || !url.trim()} onClick={saveUrl}>Save</Button>
        </div>
        {site.site_url && <p className="mt-2 text-[12.5px] text-muted">Links in your choices point to {hostOf(site.site_url)}.</p>}
      </section>
      <section className="card flex items-center gap-4 p-6">
        <div className="flex-1">
          <h3 className="text-[15.5px] font-semibold">Clear results</h3>
          <p className="mt-0.5 text-[13.5px] text-muted">Starts your dashboard again from zero.</p>
        </div>
        {confirm ? <><Button variant="ghost" onClick={() => setConfirm(false)}>Cancel</Button><Button variant="danger" onClick={clear}>Clear everything</Button></> : <Button variant="danger" onClick={() => setConfirm(true)}>Clear</Button>}
      </section>
    </div>
  )
}

const EXTRAS: { key: keyof Features; title: string; text: string }[] = [
  { key: 'questions', title: 'Follow-up questions', text: 'After a choice, ask up to 3 quick questions, like “What type of home?” or “How old is your child?”. Add them to a choice on the Setup page.' },
  { key: 'autofill', title: 'Fill in their answers for them', text: 'When the pop-up sends someone to a form on your site, it fills in what they already told it.' },
  { key: 'leads', title: 'Ask for their details', text: 'On choices you tick, ask for a name and phone or email so you can get back to them. You get a notification for each one.' },
  { key: 'handoff', title: 'Pass “Something else” to Support AI', text: 'If Support AI is on your site, it opens and answers what they typed straight away.' },
]

/** The optional extras, each with its own switch. */
function Extras() {
  const site = useVp((s) => s.site)!
  const c = configOf(site)
  const set = async (key: keyof Features, v: boolean) => {
    try { await saveSite({ config: { ...c, features: { ...c.features, [key]: v } } }); toast.success(v ? 'Turned on' : 'Turned off') } catch (e) { toast.error((e as Error).message) }
  }
  return (
    <section className="card p-6">
      <h3 className="text-[17px] font-semibold tracking-tightish">Extras</h3>
      <div className="mt-3 divide-y divide-line">
        {EXTRAS.map((x) => (
          <div key={x.key} className="flex items-center gap-4 py-3.5">
            <div className="flex-1">
              <p className="text-[15px] font-medium">{x.title}</p>
              <p className="mt-0.5 text-[13.5px] text-muted">{x.text}</p>
            </div>
            <Switch label={x.title} checked={!!c.features[x.key]} onChange={(v) => set(x.key, v)} />
          </div>
        ))}
      </div>
    </section>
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
