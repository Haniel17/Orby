import { spendingAlerts } from './alerts'
import { formatINR } from './money'
import { itemsOn } from './planner'
import { moduleOn, type OrbyState } from './sample-data'
import { billsWhen, subscriptionReminders } from './subscriptions'

// Which reminder emails are due for one person at one moment (api/reminders sends them). Each email has a key that is
// stored once sent, so a run that repeats, overlaps or retries never sends the same reminder twice.

export interface Mail {
  key: string
  subject: string
  text: string
}

// The morning plan goes out from 07:00; after noon it would be stale, so a missed morning is skipped.
const MORNING = '07:00'
const NOON = '12:00'

export function isTimeZone(tz: unknown): tz is string {
  if (typeof tz !== 'string' || tz.length > 64) return false
  try {
    new Intl.DateTimeFormat('en', { timeZone: tz })
    return true
  } catch {
    return false
  }
}

// The wall-clock date and minute in a zone: 'YYYY-MM-DD' and 'YYYY-MM-DDTHH:MM', comparable with what the app stores.
export function zonedMinute(at: Date, tz: string) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(at)
  const p = Object.fromEntries(parts.map(x => [x.type, x.value]))
  const date = `${p.year}-${p.month}-${p.day}`
  return { date, minute: `${date}T${p.hour}:${p.minute}` }
}

// Typed names go into a mail header; a line break there would start a new header.
const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim()

export function dueMails(state: OrbyState, at: Date, site: string): Mail[] {
  if (state.emailReminders === false || !isTimeZone(state.timezone)) return []
  const { date, minute } = zonedMinute(at, state.timezone)
  // A reminder older than a day is not sent: it would only be noise after a long outage or when emails first switch on.
  const dayAgo = zonedMinute(new Date(at.getTime() - 86_400_000), state.timezone).minute
  const today = new Date(`${date}T00:00:00Z`)
  const clock = minute.slice(11)
  const mails: Mail[] = []
  const footer = `\n\nOpen Orby: ${site}/home\nTurn these emails off in Settings: ${site}/menu`

  if (moduleOn(state.modules, 'tasks')) {
    for (const t of state.tasks) {
      if (t.done || t.remindAt === undefined || t.remindAt > minute || t.remindAt <= dayAgo) continue
      mails.push({
        key: `task:${t.id}:${t.remindAt}`,
        subject: `Reminder: ${oneLine(t.title)}`,
        text: `${t.title}${t.due ? `\nDue ${t.due}` : ''}\n\nTick it off in Tasks: ${site}/tasks${footer}`,
      })
    }
  }

  if (clock < MORNING) return mails

  // Spending alerts, the same ones the bell shows, each emailed once (its key).
  for (const a of spendingAlerts(state, today)) {
    mails.push({
      key: `alert:${a.key}`,
      subject: oneLine(a.title),
      text: `${a.title}\n${a.detail}\n\nSee it in Orby: ${site}${a.href}${footer}`,
    })
  }

  for (const r of subscriptionReminders(state, today)) {
    mails.push({
      key: `sub:${r.id}:${r.date}`,
      subject: `${oneLine(r.name)} ${billsWhen(r.daysLeft)}: ${formatINR(r.amount)}`,
      text: `${r.name} ${billsWhen(r.daysLeft)} (${r.date}) for ${formatINR(r.amount)}.\n\nSee your subscriptions: ${site}/finance/subscriptions${footer}`,
    })
  }

  if (clock >= NOON) return mails
  const lines = [
    ...(moduleOn(state.modules, 'planner') ? itemsOn(state, today) : []).map(
      i => `${i.start ? `${i.start}${i.end ? `–${i.end}` : ''}` : 'All day'}  ${i.title}`,
    ),
    ...(moduleOn(state.modules, 'tasks') ? state.tasks.filter(t => !t.done && t.due === date) : []).map(t => `To do  ${t.title}`),
  ]
  // Nothing planned means no email: a daily "nothing today" is what makes people stop reading.
  if (lines.length > 0) {
    mails.push({
      key: `digest:${date}`,
      subject: `Your day: ${lines.length} ${lines.length === 1 ? 'thing' : 'things'} planned`,
      text: `Good morning. Here is ${date}:\n\n${lines.join('\n')}${footer}`,
    })
  }
  return mails
}
