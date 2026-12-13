import { toast } from '@/components/ui/Toast'

/** What a generate run made, said plainly: new questions from the info, plus other ways of asking them. */
export function qaToast(r: { added: number; variants?: number; total?: number; full?: boolean }, asked: number) {
  const v = r.variants ?? 0, real = r.added - v
  const parts = `${real} new from your info${v ? ` and ${v} other ways customers ask the same things (same answers, so ones you already approved stay approved)` : ''}`
  if (!r.added) toast('No new questions left in your info. Add more FAQs, guides or documents in Knowledge, then try again.')
  else if (r.added >= asked) toast.success(`Added ${r.added} questions: ${parts}.`)
  else if (r.full) toast(`Added ${r.added} questions: ${parts}. Your list is full (5,000).`)
  else toast(`Added ${r.added} of the ${asked} you asked for: ${parts}. That's everything your info can give right now${r.total ? ` (${r.total} in your list)` : ''}. To get more, add FAQs, guides or documents in Knowledge.`)
}
