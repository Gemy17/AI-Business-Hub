import { MessageCircle, UserRound } from 'lucide-react'

/** The "demo picture" on Support AI's About page: an illustration of the dashboard and the website chat. */
export function SupportPreview() {
  return (
    <div className="relative aspect-[4/3] select-none overflow-hidden bg-subtle p-6 text-[11px]" aria-label="Example of the Support AI dashboard and website chat">
      <span className="absolute left-4 top-4 rounded-full bg-surface px-2.5 py-1 text-[10.5px] font-semibold uppercase tracking-wide text-muted ring-1 ring-line">Example</span>
      <div className="mt-8 grid grid-cols-3 gap-2.5">
        {[['Questions asked', '1,284'], ['Answered by AI', '92%'], ['Team needed', '3']].map(([l, v], i) => (
          <div key={l} className="rounded-xl border border-line bg-surface p-3 shadow-card">
            <p className="text-muted">{l}</p>
            <p className={`mt-1 text-[20px] font-semibold tracking-tight ${i === 2 ? 'text-accent' : ''}`}>{v}</p>
          </div>
        ))}
      </div>
      <div className="mt-2.5 w-[58%] rounded-xl border border-line bg-surface p-3 shadow-card">
        <p className="font-semibold">Team needed</p>
        {['Can I change my payout bank?', 'My job was cancelled, refund?', 'Do you work in Geelong?'].map((q) => (
          <div key={q} className="mt-2 flex items-center gap-2"><span className="h-1.5 w-1.5 rounded-full bg-accent" /><span className="truncate">{q}</span></div>
        ))}
      </div>
      <div className="absolute bottom-5 right-5 w-[46%] overflow-hidden rounded-2xl border border-line bg-surface shadow-pop">
        <div className="flex items-center gap-2 bg-accent px-3 py-2.5 text-accent-ink"><span className="grid h-5 w-5 place-items-center rounded-full bg-white/25 text-[10px] font-bold">S</span><span className="font-semibold">Support</span></div>
        <div className="space-y-1.5 bg-subtle p-2.5">
          <div className="ml-auto w-fit max-w-[85%] rounded-xl rounded-br-sm bg-ink px-2.5 py-1.5 text-bg">How do I sign up?</div>
          <div className="w-fit max-w-[90%] rounded-xl rounded-bl-sm border border-line bg-surface px-2.5 py-1.5 leading-snug">1. Click Log In, then Sign Up<br />2. Choose Junior, Parent or Poster<br />3. Continue with Google</div>
          <div className="flex items-center gap-1 text-[10px] text-accent"><UserRound className="h-3 w-3" /> Hands tricky ones to your team</div>
        </div>
      </div>
      <span className="absolute bottom-5 left-6 grid h-11 w-11 place-items-center rounded-full bg-accent text-accent-ink shadow-pop"><MessageCircle className="h-5 w-5" /></span>
    </div>
  )
}
