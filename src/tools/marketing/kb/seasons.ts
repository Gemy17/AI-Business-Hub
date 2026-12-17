/*
 * Seasonal dates the planner uses for timely posts. Worked out by code for any year, no internet needed.
 * Australia by default (southern seasons); businesses outside Australia get northern seasons and their
 * Mother's and Father's Day dates.
 */

export interface SeasonEvent {
  id: string
  name: string
  /** First and last day (inclusive). */
  start: Date
  end: Date
  /** A short line the posts can use, e.g. "School holidays are here". */
  hook: string
  /** Post about it this many days before it starts. */
  lead: number
  /** No posts on this day (e.g. Christmas Day): it's quiet online and staff are off. */
  quiet?: boolean
}

const d = (y: number, m: number, day: number) => new Date(y, m - 1, day)
const add = (x: Date, n: number) => new Date(x.getFullYear(), x.getMonth(), x.getDate() + n)

/** nth weekday of a month (n = 1..5, or -1 for the last). weekday 0 = Sunday. */
function nth(y: number, m: number, weekday: number, n: number) {
  if (n === -1) {
    const last = d(y, m + 1, 0)
    return add(last, -((last.getDay() - weekday + 7) % 7))
  }
  const first = d(y, m, 1)
  return add(first, ((weekday - first.getDay() + 7) % 7) + (n - 1) * 7)
}

/** Easter Sunday (Meeus/Jones/Butcher). */
function easter(y: number) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, dd = Math.floor(b / 4), e = b % 4
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - dd - g + 15) % 30
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451)
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1
  return d(y, month, day)
}

export function eventsFor(year: number, australia = true): SeasonEvent[] {
  const e = easter(year)
  const ev = (id: string, name: string, start: Date, end: Date, hook: string, lead = 7, quiet = false): SeasonEvent => ({ id, name, start, end, hook, lead, quiet })
  const list: SeasonEvent[] = [
    ev('newyear', 'New Year', d(year, 1, 1), d(year, 1, 7), 'New year, fresh start', 5),
    ev('valentines', 'Valentine’s Day', d(year, 2, 14), d(year, 2, 14), 'Valentine’s Day is coming', 10),
    ev('easter', 'Easter', add(e, -2), add(e, 1), 'Easter long weekend', 10),
    ev('halloween', 'Halloween', d(year, 10, 31), d(year, 10, 31), 'Halloween', 10),
    ev('blackfriday', 'Black Friday', add(nth(year, 11, 4, 4), 1), add(nth(year, 11, 4, 4), 4), 'Black Friday sale', 7),
    ev('christmas', 'Christmas', d(year, 12, 1), d(year, 12, 24), 'Christmas is coming', 14),
    ev('xmasday', 'Christmas Day', d(year, 12, 25), d(year, 12, 25), 'Merry Christmas', 0, true),
    ev('givingday', 'Giving Tuesday', add(nth(year, 11, 4, 4), 5), add(nth(year, 11, 4, 4), 5), 'Giving Tuesday', 7),
    ev('mensHealth', 'Men’s Health Week', nth(year, 6, 1, 2), add(nth(year, 6, 1, 2), 6), 'Men’s Health Week', 5),
    ev('womensHealth', 'Women’s Health Week', nth(year, 9, 1, 1), add(nth(year, 9, 1, 1), 6), 'Women’s Health Week', 5),
  ]
  if (australia) {
    list.push(
      ev('ausday', 'Australia Day', d(year, 1, 26), d(year, 1, 26), 'Australia Day long weekend', 5),
      ev('backtoschool', 'Back to school', d(year, 1, 20), d(year, 2, 5), 'Back to school', 10),
      ev('mothersday', 'Mother’s Day', nth(year, 5, 0, 2), nth(year, 5, 0, 2), 'Mother’s Day is this Sunday', 12),
      ev('fathersday', 'Father’s Day', nth(year, 9, 0, 1), nth(year, 9, 0, 1), 'Father’s Day is this Sunday', 12),
      ev('eofy', 'End of financial year', d(year, 6, 1), d(year, 6, 30), 'End of financial year', 10),
      ev('taxtime', 'Tax time', d(year, 7, 1), d(year, 10, 31), 'Tax time', 3),
      ev('budget', 'Federal budget', nth(year, 5, 2, 2), nth(year, 5, 2, 2), 'Budget news', 2),
      ev('melbcup', 'Melbourne Cup', nth(year, 11, 2, 1), nth(year, 11, 2, 1), 'Melbourne Cup day', 7),
      ev('clickfrenzy', 'Click Frenzy', nth(year, 11, 2, 2), add(nth(year, 11, 2, 2), 2), 'Click Frenzy sale', 7),
      ev('formal', 'Formal season', d(year, 11, 1), d(year, 12, 10), 'Formal season', 14),
      ev('spring', 'Spring', d(year, 9, 1), d(year, 11, 30), 'Spring is here', 5),
      ev('summer', 'Summer', d(year, 12, 1), d(year + 1, 2, 28), 'Summer is here', 5),
      ev('autumn', 'Autumn', d(year, 3, 1), d(year, 5, 31), 'Autumn is here', 5),
      ev('winter', 'Winter', d(year, 6, 1), d(year, 8, 31), 'Winter is here', 5),
      ev('storm', 'Storm season', d(year, 10, 15), d(year, 11, 30), 'Storm season is coming', 10),
      ev('endoflease', 'End-of-year moving season', d(year, 12, 1), d(year + 1, 1, 31), 'Moving season', 10),
      ev('exams', 'Exam season', d(year, 10, 1), d(year, 11, 10), 'Exam season', 14),
      ev('kingsbday', 'King’s Birthday long weekend', nth(year, 6, 1, 2), nth(year, 6, 1, 2), 'Long weekend', 5),
      ev('longweekend', 'Labour Day long weekend', nth(year, 10, 1, 1), nth(year, 10, 1, 1), 'Long weekend', 7),
      // School holidays differ a little by state; these are the usual windows.
      ev('holidays', 'Summer school holidays', d(year, 12, 18), d(year + 1, 1, 27), 'School holidays are here', 10),
      ev('holidays', 'Autumn school holidays', add(e, -1), add(e, 13), 'School holidays are here', 10),
      ev('holidays', 'Winter school holidays', d(year, 6, 29), d(year, 7, 12), 'School holidays are here', 10),
      ev('holidays', 'Spring school holidays', d(year, 9, 21), d(year, 10, 5), 'School holidays are here', 10),
      ev('term', 'New school term', d(year, 7, 13), d(year, 7, 20), 'New school term', 10),
    )
  } else {
    list.push(
      ev('backtoschool', 'Back to school', d(year, 8, 15), d(year, 9, 5), 'Back to school', 10),
      ev('mothersday', 'Mother’s Day', nth(year, 5, 0, 2), nth(year, 5, 0, 2), 'Mother’s Day is this Sunday', 12),
      ev('fathersday', 'Father’s Day', nth(year, 6, 0, 3), nth(year, 6, 0, 3), 'Father’s Day is this Sunday', 12),
      ev('spring', 'Spring', d(year, 3, 1), d(year, 5, 31), 'Spring is here', 5),
      ev('summer', 'Summer', d(year, 6, 1), d(year, 8, 31), 'Summer is here', 5),
      ev('autumn', 'Autumn', d(year, 9, 1), d(year, 11, 30), 'Autumn is here', 5),
      ev('winter', 'Winter', d(year, 12, 1), d(year + 1, 2, 28), 'Winter is here', 5),
      ev('holidays', 'Summer holidays', d(year, 7, 1), d(year, 8, 31), 'Summer holidays are here', 10),
      ev('eofy', 'End of tax year', d(year, 3, 15), d(year, 4, 15), 'End of the tax year', 10),
      ev('taxtime', 'Tax time', d(year, 2, 1), d(year, 4, 15), 'Tax time', 3),
    )
  }
  return list
}

/** Events that overlap the days from `from` for `days` days, including ones worth posting about early. */
export function upcoming(from: Date, days: number, australia = true): SeasonEvent[] {
  const to = add(from, days)
  const all = [...eventsFor(from.getFullYear() - 1, australia), ...eventsFor(from.getFullYear(), australia), ...eventsFor(from.getFullYear() + 1, australia)]
  return all
    .filter((e) => add(e.start, -e.lead) <= to && e.end >= from)
    .sort((a, b) => a.start.getTime() - b.start.getTime())
}

export const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
export { add as addDays }
