import { useState } from 'react'
import { Code2, Copy, LayoutGrid, MessageCircle, MessagesSquare, BookOpen, Settings2 } from 'lucide-react'
import type { ToolDef } from '../types'
import { PreviewBanner, Row, Section, Stat } from '@/components/Bits'
import { Badge, Avatar } from '@/components/ui/Controls'
import { Button } from '@/components/ui/Button'
import { Input, Textarea } from '@/components/ui/Input'
import { toast } from '@/components/ui/Toast'
import { useStore } from '@/lib/store'

const chats = [
  { name: 'Rachel M.', topic: 'Quote for a rear extension in Ryde', time: '18m', status: 'Lead captured' },
  { name: 'Daniel K.', topic: 'Knockdown rebuild, 3 bed single storey', time: '1h', status: 'Lead captured' },
  { name: 'Priya S.', topic: 'Do you do bathroom renos only?', time: '3h', status: 'Answered' },
  { name: 'Tom B.', topic: 'Second storey addition, rough cost?', time: '5h', status: 'Lead captured' },
  { name: 'Grace L.', topic: 'Do you handle council approvals for granny flats?', time: '6h', status: 'Needs you' },
  { name: 'Ben H.', topic: 'Are you licensed and insured?', time: '1d', status: 'Answered' },
]

function Overview() {
  return (
    <>
      <PreviewBanner text="Support AI is the first tool we’re building. This is where it will live; the numbers below are sample data." />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Chats this week" value="38" trend={12.4} sub="vs last week" />
        <Stat label="Answered instantly" value="92%" sub="no waiting" delay={0.05} />
        <Stat label="Leads captured" value="11" trend={22} sub="vs last week" delay={0.1} />
        <Stat label="Needs you" value="1" sub="question to answer" delay={0.15} />
      </div>
      <Section title="Latest conversations" className="mt-5">
        {chats.slice(0, 4).map((c) => <ChatRow key={c.name} {...c} />)}
      </Section>
    </>
  )
}

function ChatRow({ name, topic, time, status }: (typeof chats)[number]) {
  return (
    <Row>
      <Avatar name={name} size={34} className="!rounded-full !bg-subtle !text-ink ring-1 ring-line" />
      <div className="min-w-0 flex-1">
        <p className="text-[14px] font-medium">{name}</p>
        <p className="truncate text-[13px] text-muted">{topic}</p>
      </div>
      <Badge tone={status === 'Needs you' ? 'accent' : status === 'Lead captured' ? 'good' : 'neutral'}>{status}</Badge>
      <span className="hidden w-8 text-right text-[12px] text-faint sm:block">{time}</span>
    </Row>
  )
}

function Conversations() {
  return (
    <>
      <PreviewBanner text="Real conversations from your website chat will show up here." />
      <Section title="All conversations">{chats.map((c) => <ChatRow key={c.name} {...c} />)}</Section>
    </>
  )
}

function Knowledge() {
  const [answer, setAnswer] = useState('')
  const [saved, setSaved] = useState(false)
  const business = useStore((s) => s.business)
  const faqs = [
    ['What areas do you build in?', `We build across ${business?.state ?? 'NSW'}.`],
    ['What do you build?', business?.buildTypes.join(', ') || 'New homes and renovations.'],
    ['Are you licensed and insured?', 'Yes. Licence details are listed on our website.'],
  ]
  return (
    <>
      <PreviewBanner text="Support AI learns from your business profile and the answers you add here. It already knows what you told us during setup." />
      {!saved && (
        <Section title="Waiting for your answer" action={<Badge tone="accent">1 new</Badge>} className="mb-5">
          <div className="space-y-3 p-5">
            <p className="text-[14px]">“Do you handle council approvals for granny flats?”</p>
            <Textarea rows={3} placeholder="Type your answer once. I’ll use it every time someone asks." value={answer} onChange={(e) => setAnswer(e.target.value)} />
            <div className="flex justify-end">
              <Button variant="accent" disabled={!answer.trim()} onClick={() => { setSaved(true); toast.success('Saved. Support AI will use this answer') }}>Save answer</Button>
            </div>
          </div>
        </Section>
      )}
      <Section title="What Support AI knows">
        {faqs.map(([q, a]) => (
          <Row key={q}><div><p className="text-[14px] font-medium">{q}</p><p className="text-[13px] text-muted">{a}</p></div></Row>
        ))}
        {saved && <Row><div><p className="text-[14px] font-medium">Do you handle council approvals for granny flats?</p><p className="text-[13px] text-muted">{answer}</p></div></Row>}
      </Section>
    </>
  )
}

function Widget() {
  const business = useStore((s) => s.business)
  const code = `<script src="https://widget.aibusinesshub.app/v1.js" data-business="${business?.id ?? 'your-id'}" async></script>`
  return (
    <>
      <PreviewBanner text="Paste one line into your website and a chat bubble appears. The address below is a placeholder until Support AI launches." />
      <div className="grid gap-5 lg:grid-cols-2">
        <Section title="Add to your website">
          <div className="space-y-3 p-5">
            <pre className="overflow-x-auto rounded-xl bg-[#0A0A0A] p-4 text-[12.5px] leading-relaxed text-white/80 ring-1 ring-white/10"><code>{code}</code></pre>
            <Button variant="secondary" onClick={() => { navigator.clipboard?.writeText(code); toast.success('Copied to clipboard') }}><Copy className="h-4 w-4" /> Copy code</Button>
          </div>
        </Section>
        <Section title="How it looks">
          <div className="relative h-64 bg-subtle">
            <div className="absolute bottom-20 right-5 w-60 rounded-2xl border border-line bg-surface p-3 text-[13px] shadow-pop">
              <p className="font-semibold">{business?.name ?? 'Your business'}</p>
              <p className="mt-1 text-muted">Hi! Ask me anything about building with us. I usually reply straight away.</p>
            </div>
            <div className="absolute bottom-5 right-5 grid h-12 w-12 place-items-center rounded-full bg-accent text-accent-ink shadow-pop"><MessageCircle className="h-5 w-5" /></div>
          </div>
        </Section>
      </div>
    </>
  )
}

function SupportSettings() {
  return (
    <>
      <PreviewBanner text="Settings for how Support AI talks to your customers." />
      <Section title="Personality">
        <div className="grid gap-4 p-5 sm:grid-cols-2">
          <Input label="Assistant name" defaultValue="Sam" />
          <Input label="Reply to leads by" defaultValue="Email and SMS" />
          <div className="sm:col-span-2"><Textarea label="How should it sound?" rows={3} defaultValue="Friendly and straight to the point, like a builder who knows their stuff." /></div>
        </div>
        <div className="flex justify-end border-t border-line px-5 py-3"><Button onClick={() => toast.success('Settings saved')}>Save</Button></div>
      </Section>
    </>
  )
}

export const support: ToolDef = {
  id: 'support',
  name: 'Support AI',
  tagline: 'Answers customers on your website, 24/7',
  description: 'A chat assistant on your website that knows your business. It answers questions instantly, captures leads with their job details, and only bothers you when it really needs to.',
  icon: MessageCircle,
  status: 'early-access',
  price: 49,
  features: ['Website chat bubble, set up in one line', 'Knows your services, areas and prices', 'Captures leads with job details', 'Hands tricky questions to you'],
  pages: [
    { slug: '', title: 'Overview', icon: LayoutGrid, component: Overview },
    { slug: 'conversations', title: 'Conversations', icon: MessagesSquare, component: Conversations },
    { slug: 'knowledge', title: 'Knowledge', icon: BookOpen, component: Knowledge },
    { slug: 'widget', title: 'Website widget', icon: Code2, component: Widget },
    { slug: 'settings', title: 'Settings', icon: Settings2, component: SupportSettings },
  ],
}
