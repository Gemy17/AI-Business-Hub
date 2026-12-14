import { useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { BookOpen, FileText, Globe, Keyboard, Pencil, Sparkles, Trash2, Upload } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Input, Textarea } from '@/components/ui/Input'
import { Empty, Segmented } from '@/components/ui/Controls'
import { Sheet } from '@/components/ui/Sheet'
import { toast } from '@/components/ui/Toast'
import { cn, timeAgo } from '@/lib/cn'
import { desktop } from '@/lib/system'
import { api, useLive, type KnowledgeItem } from './api'
import { ACCEPT, readFileText } from './readFile'

const KIND = { text: { icon: Keyboard, label: 'Typed in' }, file: { icon: FileText, label: 'File' }, website: { icon: Globe, label: 'Website' }, template: { icon: Sparkles, label: 'Pre-loaded' } }

export function KnowledgePage() {
  const { value, error, reload } = useLive<{ items: KnowledgeItem[] }>('owner.knowledge', {}, 0)
  const [editing, setEditing] = useState<string | null>(null)
  const items = value?.items ?? []
  const total = items.reduce((n, i) => n + i.chars, 0)

  return (
    <div className="grid grid-cols-[minmax(0,1fr)_400px] items-start gap-5">
      <section className="card overflow-hidden">
        <div className="flex items-center justify-between border-b border-line px-6 py-4">
          <div>
            <h3 className="text-[15px] font-semibold tracking-tightish">What your assistant knows</h3>
            <p className="text-[13px] text-muted">It answers only from this. {total > 0 && `About ${Math.round(total / 1800).toLocaleString()} pages of info.`}</p>
          </div>
        </div>
        {error && <p className="p-6 text-[14px] text-muted">{error}</p>}
        {!value && !error && <div className="space-y-2 p-4">{[0, 1].map((i) => <div key={i} className="h-20 animate-pulse rounded-xl bg-subtle" />)}</div>}
        {value && !items.length && <Empty icon={<BookOpen className="h-5 w-5" />} title="Nothing yet" body="Add a document, your website or some notes on the right." />}
        <ul>
          <AnimatePresence initial={false}>
            {items.map((k) => {
              const K = KIND[k.kind] ?? KIND.text
              return (
                <motion.li key={k.id} layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, height: 0 }} className="group flex gap-4 border-b border-line px-6 py-4 last:border-0">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-subtle ring-1 ring-inset ring-line"><K.icon className="h-[18px] w-[18px]" /></span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-semibold">{k.title}</p>
                    <p className="text-[12.5px] text-muted">{K.label} · {Math.max(1, Math.round(k.chars / 1800))} page{k.chars > 2700 ? 's' : ''} · {timeAgo(k.created_at)}{k.source && k.kind === 'website' ? ` · ${k.source}` : ''}</p>
                    <p className="mt-1.5 line-clamp-2 text-[13.5px] text-muted">{k.preview.replace(/[#*]/g, '')}</p>
                  </div>
                  <div className="flex shrink-0 items-start gap-1 opacity-60 transition-opacity group-hover:opacity-100">
                    <button onClick={() => setEditing(k.id)} title="View or edit" className="rounded-lg p-2 text-muted hover:bg-subtle hover:text-ink"><Pencil className="h-4 w-4" /></button>
                    <button onClick={async () => { try { await api('owner.knowledge_delete', { id: k.id }); toast('Removed'); reload() } catch (e) { toast.error((e as Error).message) } }} title="Remove" className="rounded-lg p-2 text-muted hover:bg-subtle hover:text-bad"><Trash2 className="h-4 w-4" /></button>
                  </div>
                </motion.li>
              )
            })}
          </AnimatePresence>
        </ul>
      </section>
      <AddKnowledge onAdded={reload} />
      <EditItem id={editing} onClose={() => setEditing(null)} onSaved={reload} />
    </div>
  )
}

export function AddKnowledge({ onAdded }: { onAdded: () => void }) {
  const [mode, setMode] = useState<'type' | 'file' | 'web'>('file')
  const [title, setTitle] = useState('')
  const [text, setText] = useState('')
  const [url, setUrl] = useState('')
  const [busy, setBusy] = useState(false)
  const [drag, setDrag] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const addFiles = async (files: FileList | null) => {
    if (!files?.length) return
    setBusy(true)
    for (const f of Array.from(files)) {
      try {
        const content = (await readFileText(f)).trim()
        if (content.length < 20) throw new Error('No readable text found in it (scanned PDFs can’t be read yet).')
        await api('owner.knowledge_add', { kind: 'file', title: f.name, source: f.name, content })
        toast.success(`Learned from ${f.name}`)
      } catch (e) { toast.error(`${f.name}: ${(e as Error).message}`) }
    }
    setBusy(false); onAdded()
    if (fileRef.current) fileRef.current.value = ''
  }
  const addText = async () => {
    setBusy(true)
    try { await api('owner.knowledge_add', { kind: 'text', title: title.trim() || 'Notes', content: text }); setTitle(''); setText(''); toast.success('Saved. Your assistant knows this now.'); onAdded() } catch (e) { toast.error((e as Error).message) } finally { setBusy(false) }
  }
  const addWeb = async () => {
    setBusy(true)
    try {
      // The desktop app reads the site in a real browser, so sites built with JavaScript (Lovable, Wix, React apps) come through too.
      if (desktop?.scanWebsite) {
        const r = await desktop.scanWebsite(url.trim())
        if (r.ok && r.result.wall) throw new Error(`That site needs a ${r.result.wall === 'a sign-in page' ? '' : r.result.wall + ' '}sign-in first, so its pages can’t be read here. Sign in to it in Settings → Business → Website sign-ins instead.`)
        const pages = r.ok ? r.result.pages.filter((p) => p.text.trim().length > 40) : []
        const content = pages.map((p) => `Page: ${p.url}\n${p.title ? p.title + '\n' : ''}${p.text}`).join('\n\n')
        if (content.length > 200) {
          let host = url.trim()
          try { host = new URL(/^https?:/i.test(host) ? host : 'https://' + host).hostname.replace(/^www\./, '') } catch { /* keep it */ }
          await api('owner.knowledge_add', { kind: 'website', title: `Website: ${host}`, source: r.ok ? r.result.url : url.trim(), content })
          setUrl(''); toast.success(`Read ${pages.length} page${pages.length === 1 ? '' : 's'} of your website`); onAdded()
          return
        }
      }
      const r = await api<{ chars: number }>('owner.read_website', { url: url.trim() })
      if (!r.chars) throw new Error('No readable text came through from that website. Upload a file or paste the text instead.')
      setUrl(''); toast.success(`Read your website (about ${Math.max(1, Math.round(r.chars / 1800))} pages)`); onAdded()
    } catch (e) { toast.error((e as Error).message) } finally { setBusy(false) }
  }

  return (
    <section className="card sticky top-4 p-6">
      <h3 className="text-[15px] font-semibold tracking-tightish">Teach it something new</h3>
      <div className="mt-4"><Segmented id="add-kind" value={mode} onChange={setMode} options={[{ value: 'file', label: 'File', icon: <Upload className="h-4 w-4" /> }, { value: 'web', label: 'Website', icon: <Globe className="h-4 w-4" /> }, { value: 'type', label: 'Type it', icon: <Keyboard className="h-4 w-4" /> }]} /></div>
      <div className="mt-5">
        {mode === 'file' && (
          <>
            <button onClick={() => fileRef.current?.click()} onDragOver={(e) => { e.preventDefault(); setDrag(true) }} onDragLeave={() => setDrag(false)} onDrop={(e) => { e.preventDefault(); setDrag(false); addFiles(e.dataTransfer.files) }}
              className={cn('grid w-full place-items-center rounded-2xl border-2 border-dashed px-6 py-10 text-center transition-colors', drag ? 'border-accent bg-accent/5' : 'border-line hover:bg-subtle')}>
              <Upload className="h-6 w-6 text-muted" />
              <p className="mt-3 text-[15px] font-semibold">{busy ? 'Reading…' : 'Drop files here or click to choose'}</p>
              <p className="mt-1 text-[13px] text-muted">PDF, Word, text, Markdown, CSV or HTML. FAQs, guides, price lists, policies.</p>
            </button>
            <input ref={fileRef} type="file" multiple accept={ACCEPT} className="hidden" onChange={(e) => addFiles(e.target.files)} />
          </>
        )}
        {mode === 'web' && (
          <div className="space-y-3">
            <Input label="Website address" placeholder="www.yourbusiness.com.au" value={url} onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && url.trim() && addWeb()} />
            <p className="text-[13px] text-muted">It reads that page and up to 9 linked pages on the same site, the way a browser shows them. If nothing comes through, upload a file or paste the text instead.</p>
            <Button full loading={busy} disabled={!url.trim()} onClick={addWeb}>Read website</Button>
          </div>
        )}
        {mode === 'type' && (
          <div className="space-y-3">
            <Input label="Title" placeholder="e.g. Opening hours, Refund rules" value={title} onChange={(e) => setTitle(e.target.value)} />
            <Textarea label="What should it know?" rows={8} placeholder="Write it like you'd explain it to a new staff member." value={text} onChange={(e) => setText(e.target.value)} />
            <Button full loading={busy} disabled={text.trim().length < 3} onClick={addText}>Save</Button>
          </div>
        )}
      </div>
    </section>
  )
}

function EditItem({ id, onClose, onSaved }: { id: string | null; onClose: () => void; onSaved: () => void }) {
  return (
    <Sheet open={!!id} onClose={onClose} title="Knowledge" className="sm:max-w-[760px]">
      {id && <EditBody id={id} onClose={onClose} onSaved={onSaved} />}
    </Sheet>
  )
}
function EditBody({ id, onClose, onSaved }: { id: string; onClose: () => void; onSaved: () => void }) {
  const { value } = useLive<{ item: { title: string; content: string } }>('owner.knowledge_get', { id }, 0)
  const [title, setTitle] = useState<string>()
  const [content, setContent] = useState<string>()
  const [busy, setBusy] = useState(false)
  if (!value) return <div className="h-64 animate-pulse rounded-xl bg-subtle" />
  const t = title ?? value.item.title
  const c = content ?? value.item.content
  return (
    <div className="space-y-3">
      <Input label="Title" value={t} onChange={(e) => setTitle(e.target.value)} />
      <Textarea label="Content" rows={16} value={c} onChange={(e) => setContent(e.target.value)} className="font-mono text-[13px]" />
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button loading={busy} onClick={async () => { setBusy(true); try { await api('owner.knowledge_update', { id, title: t, content: c }); toast.success('Saved'); onSaved(); onClose() } catch (e) { toast.error((e as Error).message) } finally { setBusy(false) } }}>Save changes</Button>
      </div>
    </div>
  )
}
