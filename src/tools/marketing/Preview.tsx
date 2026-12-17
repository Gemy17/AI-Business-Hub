import { MINIS } from './minis'

/** About-page preview: what the tool does (no made-up numbers). */
export function MarketingPreview() {
  return (
    <div className="grid grid-cols-2 gap-3 p-6">
      {MINIS.map((m) => (
        <div key={m.id} className="flex items-start gap-3 rounded-2xl bg-surface p-4 ring-1 ring-line">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-accent/10 text-accent"><m.icon className="h-4 w-4" /></span>
          <div><p className="text-[14px] font-semibold">{m.name}</p><p className="text-[12.5px] text-muted">{m.desc}</p></div>
        </div>
      ))}
    </div>
  )
}
