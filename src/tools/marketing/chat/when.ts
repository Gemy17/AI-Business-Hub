/*
 * Understands when a post should go out, the way people say it: "Friday at 3pm", "tomorrow morning", "in 2 hours",
 * "25 January", "next week", "at 5". Plain code, no AI.
 */
const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const MON = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)'
const DAY = '(?:mon(?:day)?|tue(?:s(?:day)?)?|wed(?:nesday)?|thu(?:rs?(?:day)?)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?)'
const TIME = '(?:(?:at |around |@ ?)?\\d{1,2}(?:[:.]\\d{2})? ?(?:am|pm)|(?:at |around |@ ?)\\d{1,2}(?:[:.]\\d{2})?|\\d{1,2}:\\d{2}|(?:at |in the )?(?:noon|midday|lunch ?time|morning|afternoon|evening|night))'
const DATE = `(?:today|tonight|tomorrow|next week|in \\d+ (?:minutes?|hours?|days?|weeks?)|in an hour|(?:this |next |on )?${DAY}|(?:on )?(?:the )?\\d{1,2}(?:st|nd|rd|th)?(?: of)? ${MON}|(?:on )?${MON} \\d{1,2}(?:st|nd|rd|th)?|(?:on )?\\d{1,2}/\\d{1,2}|(?:on )?the \\d{1,2}(?:st|nd|rd|th))`
/** One "when" phrase: a day, a time, or both in either order. */
export const WHEN = `(?:${DATE}(?:,? ${TIME})?|${TIME}(?: (?:on )?${DATE})?)`

export interface When { date: Date; /** They said a time, not only a day. */ exact: boolean; note?: string }

export const say = (d: Date | string) => new Date(d).toLocaleString('en-AU', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', ...(new Date(d).getFullYear() !== new Date().getFullYear() ? { year: 'numeric' as const } : {}) })

export function parseWhen(text: string, bestHour: (day: number) => number, current?: Date, now = new Date()): When | null {
  const phrase = text.toLowerCase().match(new RegExp(`\\b${WHEN}\\b`))?.[0] ?? text.toLowerCase().match(new RegExp(WHEN))?.[0]
  if (!phrase) return null
  const t = phrase
  const rel = t.match(/in (an|\d+) (minute|hour|day|week)/)
  if (rel && /minute|hour/.test(rel[2])) return { date: new Date(now.getTime() + (rel[1] === 'an' ? 1 : +rel[1]) * (rel[2] === 'hour' ? 3_600_000 : 60_000)), exact: true }

  // The day
  let day: Date | null = null
  let weekday = false
  const at = (n: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + n)
  const byDate = (d: number, m: number) => {
    if (d < 1 || d > 31 || m < 0 || m > 11) return null
    let x = new Date(now.getFullYear(), m, d)
    if (x.getMonth() !== m) return null
    if (x < at(0)) x = new Date(now.getFullYear() + 1, m, d)
    return x
  }
  let m: RegExpMatchArray | null
  if (rel) day = at(+rel[1] * (rel[2] === 'week' ? 7 : 1))
  else if (/today|tonight/.test(t)) day = at(0)
  else if (/tomorrow/.test(t)) day = at(1)
  else if (/next week/.test(t)) day = at(7)
  else if ((m = t.match(new RegExp(`(\\d{1,2})(?:st|nd|rd|th)?(?: of)? (${MON})`)))) day = byDate(+m[1], MONTHS.indexOf(m[2].slice(0, 3)))
  else if ((m = t.match(new RegExp(`(${MON}) (\\d{1,2})`)))) day = byDate(+m[2], MONTHS.indexOf(m[1].slice(0, 3)))
  else if ((m = t.match(/(\d{1,2})\/(\d{1,2})/))) day = byDate(+m[1], +m[2] - 1)
  else if ((m = t.match(/the (\d{1,2})(?:st|nd|rd|th)/))) { day = new Date(now.getFullYear(), now.getMonth(), +m[1]); if (day < at(0)) day = new Date(now.getFullYear(), now.getMonth() + 1, +m[1]) }
  else if ((m = t.match(new RegExp(`\\b(${DAY})\\b`)))) {
    const want = DAYS.findIndex((d) => d.startsWith(m![1].slice(0, 3)))
    let n = (want - now.getDay() + 7) % 7
    // "next Friday" is the one in next week, not the one coming up in a day or two.
    if (/next /.test(t)) { const toMonday = ((8 - now.getDay()) % 7) || 7; n = toMonday + ((want + 6) % 7) }
    day = at(n); weekday = true
  }
  if (!day && /\d{1,2}\/\d{1,2}|\d{1,2}(?:st|nd|rd|th)/.test(t)) return null

  // The time
  let h: number | null = null, min = 0
  const clock = t.match(/(\d{1,2})(?:[:.](\d{2}))? ?(am|pm)/) || t.match(/(?:at |around |@ ?)(\d{1,2})(?:[:.](\d{2}))?/) || t.match(/(\d{1,2}):(\d{2})/)
  if (clock) {
    h = +clock[1]; min = +(clock[2] || 0)
    if (clock[3] === 'pm' && h < 12) h += 12
    else if (clock[3] === 'am' && h === 12) h = 0
    else if (!clock[3] && h >= 1 && h <= 6) h += 12 // "at 3" means the afternoon
    if (h > 23 || min > 59) return null
  } else if (/noon|midday|lunch/.test(t) && !/afternoon/.test(t)) h = 12
  else if (/morning/.test(t)) h = 9
  else if (/afternoon/.test(t)) h = 15
  else if (/evening|tonight/.test(t)) h = 18
  else if (/\bnight/.test(t)) h = 19

  const exact = h !== null
  const only = !day
  if (!day) { const base = current && current > now ? current : now; day = new Date(base.getFullYear(), base.getMonth(), base.getDate()) }
  const date = new Date(day)
  if (h !== null) date.setHours(h, min, 0, 0)
  else if (current && !weekday && !/today/.test(t)) date.setHours(current.getHours(), current.getMinutes(), 0, 0)
  else date.setHours(bestHour(day.getDay()), 0, 0, 0)
  if (date <= now) {
    if (weekday) date.setDate(date.getDate() + 7)
    else if (only) date.setDate(date.getDate() + 1)
    else { const soon = new Date(now.getTime() + 3_600_000); return { date: soon, exact, note: 'That time has already passed today, so I picked an hour from now.' } }
  }
  return { date, exact }
}
