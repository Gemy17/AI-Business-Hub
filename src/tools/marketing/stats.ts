import type { Ctx } from './brain'
import { mondayOf } from './plan'
import { estimateMonth, range } from './predict'
import { postNetworks } from './plan'
import { GOAL_NAME } from './kb/playbooks'
import type { MiniId } from './store'
import { useMkt } from './store'

/*
 * Numbers from each mini-tool that the owner can pin to the Marketing dashboard (and move and resize there).
 */

type S = ReturnType<typeof useMkt.getState>
export interface Stat { id: string; mini: MiniId; label: string; link: string; estimate?: boolean; get: (s: S, c: Ctx) => { value: string; sub?: string; pct?: number } }

const monthStart = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1).getTime() }
const inMonth = (iso?: string) => !!iso && new Date(iso).getTime() >= monthStart()
const inWeek = (iso?: string) => { if (!iso) return false; const m = mondayOf().getTime(); const t = new Date(iso).getTime(); return t >= m && t < m + 7 * 86_400_000 }
const when = (iso?: string) => (iso ? new Date(iso).toLocaleString('en-AU', { weekday: 'short', hour: 'numeric', minute: '2-digit' }) : '—')

export const STATS: Stat[] = [
  { id: 'brain.waiting', mini: 'brain', label: 'Ready to approve', link: 'approve', get: (s) => { const n = s.posts.filter((p) => p.status === 'waiting').length; return { value: String(n), sub: n ? 'posts waiting for you' : 'Nothing waiting' } } },
  { id: 'brain.week', mini: 'brain', label: 'Planned this week', link: 'brain', get: (s) => ({ value: String(s.posts.filter((p) => inWeek(p.when) && p.status !== 'skipped').length), sub: 'posts and updates' }) },
  { id: 'brain.estimate', mini: 'brain', label: 'Estimated new customers a month', link: 'tools/goals', estimate: true, get: (s, c) => { const e = estimateMonth(c, s.perWeek || c.pb.perWeek, postNetworks(c)); return { value: range(e.customers), sub: `from about ${range(e.reach)} people seeing your posts` } } },
  { id: 'brand.status', mini: 'brand', label: 'Brand Kit', link: 'tools/brand', get: (_s, c) => ({ value: c.brand.confirmed ? 'Ready' : 'Check it', sub: `${c.brand.colors.length} colours · ${c.brand.headFont}` }) },
  { id: 'goals.progress', mini: 'goals', label: 'Goal progress', link: 'tools/goals', get: (s) => { const g = s.goal; if (!g) return { value: 'No goal yet', sub: 'Pick one in Goals & Plan' }; const done = g.logs.filter((l) => inMonth(l.at)).reduce((n, l) => n + l.n, 0); return { value: `${done} of ${g.target}`, sub: GOAL_NAME[g.kind].unit + ' this month', pct: Math.min(100, Math.round((done / Math.max(1, g.target)) * 100)) } } },
  { id: 'goals.days', mini: 'goals', label: 'Days left this month', link: 'tools/goals', get: () => { const d = new Date(); const end = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); return { value: String(end - d.getDate()), sub: 'to reach your goal' } } },
  { id: 'calendar.week', mini: 'calendar', label: 'On the calendar this week', link: 'tools/calendar', get: (s) => ({ value: String(s.posts.filter((p) => inWeek(p.when) && p.status !== 'skipped').length + s.tasks.filter((t) => inWeek(t.date)).length), sub: 'posts and tasks' }) },
  { id: 'calendar.next', mini: 'calendar', label: 'Next post', link: 'tools/calendar', get: (s) => { const n = s.posts.filter((p) => ['approved', 'waiting'].includes(p.status) && new Date(p.when).getTime() > Date.now()).sort((a, b) => a.when.localeCompare(b.when))[0]; return { value: when(n?.when), sub: n ? n.text.slice(0, 60) + '…' : 'Nothing scheduled' } } },
  { id: 'writer.month', mini: 'writer', label: 'Posts written this month', link: 'tools/writer', get: (s) => ({ value: String(s.posts.filter((p) => inMonth(p.createdAt)).length) }) },
  { id: 'writer.posted', mini: 'writer', label: 'Posted this month', link: 'social', get: (s) => ({ value: String(s.posts.filter((p) => p.status === 'posted' && inMonth(p.when)).length) }) },
  { id: 'design.month', mini: 'design', label: 'Designs made this month', link: 'tools/design', get: (s) => ({ value: String(s.designs.filter((d) => inMonth(d.createdAt)).length), sub: `${s.designs.length} in total` }) },
  { id: 'flyer.made', mini: 'flyer', label: 'Flyers made', link: 'tools/flyer', get: (s) => ({ value: String(s.flyers.length), sub: `${s.flyers.reduce((n, f) => n + (f.copies || 0), 0).toLocaleString()} copies planned` }) },
  { id: 'reviews.sent', mini: 'reviews', label: 'Review requests this month', link: 'tools/reviews', get: (s) => ({ value: String(s.reviews.filter((r) => inMonth(r.at)).length), sub: `${s.reviews.filter((r) => r.reviewed).length} left a review` }) },
  { id: 'google.updates', mini: 'google', label: 'Google updates this month', link: 'tools/google', get: (s) => ({ value: String(s.posts.filter((p) => p.networks.includes('google') && p.status === 'posted' && inMonth(p.when)).length), sub: `${s.posts.filter((p) => p.networks.includes('google') && ['waiting', 'approved'].includes(p.status)).length} planned` }) },
  { id: 'social.linked', mini: 'social', label: 'Accounts linked', link: 'social', get: (s) => ({ value: String(Object.values(s.accounts).filter((a) => a?.linked).length), sub: 'of 7' }) },
  { id: 'social.posted', mini: 'social', label: 'Posted this week', link: 'social', get: (s) => ({ value: String(s.posts.filter((p) => p.status === 'posted' && inWeek(p.when)).length) }) },
  { id: 'social.failed', mini: 'social', label: 'Posts that need you', link: 'social', get: (s) => { const n = s.posts.filter((p) => p.status === 'failed').length; return { value: String(n), sub: n ? 'didn’t go out' : 'All good' } } },
]

export const DEFAULT_PINS = ['brain.waiting', 'goals.progress', 'design.month', 'social.posted', 'calendar.next', 'brain.estimate']
export const statById = (id: string) => STATS.find((s) => s.id === id)
