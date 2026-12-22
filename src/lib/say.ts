import { addDays, isoOf } from './planner'

// Reads a line typed the way it would be said ("gym every mon wed fri 7am", "lunch with Sam 1pm") into a title, the
// days it lands on and its time. Nothing is guessed beyond what the words say; a line with neither stays a plain title.
export interface Said {
  title: string
  dates: string[] // empty when the line names no day
  start?: string
  end?: string
}

export const REPEAT_WEEKS = 4 // "every" files this many weeks ahead
const DAY = '(?:mon|tues?|wed|thu(?:rs?)?|fri|sat|sun)(?:day|nesday|rsday|sday|urday)?s?'
const DAYS = `${DAY}(?:(?:\\s*(?:,|&|and|/)\\s*|\\s+)${DAY})*`
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const MONTH = `(${MONTHS.join('|')})(?:uary|ruary|ch|il|e|y|ust|t|tember|ober|ember)?`
const dowOf = (word: string) => ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'].indexOf(word.slice(0, 3))
const pad = (n: number) => String(n).padStart(2, '0')

function clock(h: string, m: string | undefined, half: string | undefined, assumePm: boolean): string | null {
  let hour = Number(h)
  const min = Number(m ?? 0)
  if (min > 59 || (half ? hour < 1 || hour > 12 : hour > 23)) return null
  if (half) hour = (hour % 12) + (half.toLowerCase() === 'pm' ? 12 : 0)
  else if (assumePm && hour >= 1 && hour <= 6) hour += 12 // "at 5" is said of an afternoon
  return `${pad(hour)}:${pad(min)}`
}

const TIME =
  /(?:\b(at|from)\s+|(@)\s*)?\b(\d{1,2})(?:([:.])(\d{2}))?\s*(am|pm)?(?:\s*(?:-|–|to)\s*(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)?)?(?![\w%₹])/gi

// `base` is the day a time alone belongs to (today, or the day open in the planner).
export function readLine(raw: string, today: Date, base: Date = today): Said {
  let text = ` ${raw.trim()} `
  let start: string | undefined
  let end: string | undefined

  for (const m of text.matchAll(TIME)) {
    const [whole, word, sign, h1, dot, m1, half1, h2, m2, half2] = m
    const said = Boolean(word || sign)
    // A bare number is an amount ("buy 2 shirts"), so a time needs am/pm, a colon, or "at".
    if (!half1 && !half2 && dot !== ':' && !said) continue
    const s = clock(h1, m1, half1 ?? half2, said)
    if (!s) continue
    start = s
    const e = h2 ? clock(h2, m2, half2 ?? half1, said) : null
    // "11-1pm" starts in the morning.
    if (e && !half1 && half2 && s >= e) start = `${pad((Number(s.slice(0, 2)) + 12) % 24)}${s.slice(2)}`
    if (e && e > start) end = e
    text = text.replace(whole, ' ')
    break
  }
  if (!start && /\bnoon\b/i.test(text)) {
    start = '12:00'
    text = text.replace(/\b(at\s+)?noon\b/i, ' ')
  }

  const dates: string[] = []
  // Only the first way of naming a day counts; the rest stays in the title.
  const take = (re: RegExp) => {
    const m = dates.length === 0 ? re.exec(text) : null
    if (m) text = text.replace(m[0], ' ')
    return m
  }
  const repeat = (dows: number[]) => {
    for (let i = 0; i < REPEAT_WEEKS * 7; i++) if (dows.includes(addDays(today, i).getUTCDay())) dates.push(isoOf(addDays(today, i)))
  }
  const dowsIn = (s: string) => [...s.toLowerCase().matchAll(new RegExp(DAY, 'g'))].map(x => dowOf(x[0]))

  if (take(/\b(every\s?day|daily|each day)\b/i)) repeat([0, 1, 2, 3, 4, 5, 6])
  if (take(/\b(every weekday|(?:on )?weekdays)\b/i)) repeat([1, 2, 3, 4, 5])
  const each = take(new RegExp(`\\b(?:every|each)\\s+(${DAYS})\\b`, 'i'))
  if (each) repeat(dowsIn(each[1]))
  if (take(/\bday after tomorrow\b/i)) dates.push(isoOf(addDays(today, 2)))
  if (take(/\b(tomorrow|tmrw|tmr)\b/i)) dates.push(isoOf(addDays(today, 1)))
  if (take(/\b(today|tonight)\b/i)) dates.push(isoOf(today))
  const dm =
    take(new RegExp(`\\b(?:on\\s+)?(\\d{1,2})(?:st|nd|rd|th)?\\s+${MONTH}\\b`, 'i')) ??
    take(new RegExp(`\\b(?:on\\s+)?${MONTH}\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b`, 'i'))
  if (dm) {
    const [d, name] = /^\d/.test(dm[1]) ? [Number(dm[1]), dm[2]] : [Number(dm[2]), dm[1]]
    const month = MONTHS.indexOf(name.toLowerCase())
    const at = (y: number) => new Date(Date.UTC(y, month, d))
    const y = today.getUTCFullYear()
    const when = at(y) < today ? at(y + 1) : at(y)
    if (when.getUTCMonth() === month) dates.push(isoOf(when))
  }
  const named = take(new RegExp(`\\b(?:on\\s+|this\\s+|next\\s+)?(${DAYS})\\b`, 'i'))
  if (named) for (const d of new Set(dowsIn(named[1]))) dates.push(isoOf(addDays(today, (d - today.getUTCDay() + 7) % 7)))
  if (start && dates.length === 0) dates.push(isoOf(base))

  const title = text
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(?:on|at|,|-)\s+|\s*(?:\bon|\bat|,|-|@)$/gi, '')
    .trim()
  const kept = (title || raw.trim()).slice(0, 120)
  return { title: kept.charAt(0).toUpperCase() + kept.slice(1), dates: dates.sort(), start, end }
}
