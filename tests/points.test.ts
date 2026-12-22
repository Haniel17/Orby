import { describe, expect, it } from 'vitest'
import { badges, boardName, earned, levelOf, pointsToday, streaks, CAPS, weekStart } from '@/lib/points'
import { EMPTY_ORBIT } from '@/lib/orbit'
import { emptyState } from '@/lib/sample-data'
import type { Task, Transaction } from '@/lib/types'

const DAY = '2026-12-22'
const base = emptyState(new Date(2026, 11, 22), { name: 'Asha' })
const none = { tasks: [], goals: [] }
const task = (id: string, done: boolean, createdAt = '2026-12-01'): Task => ({ id, title: id, done, createdAt })
const spend = (id: string, date: string): Transaction => ({ id, date, amount: 100, type: 'expense', accountId: 'a', category: 'food' })
const kinds = (a: ReturnType<typeof earned>) => a.map(x => x.kind)

describe('earning points', () => {
  it('pays for today only: older entries and reversed ones earn nothing', () => {
    expect(kinds(earned(none, { ...base, txns: [spend('1', '2026-12-21')] }, DAY))).toEqual(['open'])
    expect(kinds(earned(none, { ...base, txns: [{ ...spend('1', DAY), reversed: true }] }, DAY))).toEqual(['open'])
    expect(kinds(earned(none, { ...base, txns: [spend('1', DAY)], weights: [{ date: DAY, kg: 70 }] }, DAY))).toEqual([
      'open',
      'money',
      'weigh',
    ])
  })
  it('pays for tasks newly finished, not ones already done or restored from a backup, up to the cap', () => {
    const prev = { tasks: [task('a', false), task('b', true)], goals: [] }
    const next = { ...base, tasks: [task('a', true), task('b', true), task('old', true), task('new', true, DAY)] }
    const keys = earned(prev, next, DAY).map(a => a.key)
    expect(keys).toEqual([`open:${DAY}`, 'task:a', 'task:new'])
    const many = Array.from({ length: 14 }, (_, i) => task(`t${i}`, true, DAY))
    expect(kinds(earned(none, { ...base, tasks: many }, DAY)).filter(k => k === 'task')).toHaveLength(CAPS.task)
  })
  it('pays for plans, the Top 3, habits and looking after yourself, on the day itself', () => {
    const orbit = {
      ...EMPTY_ORBIT,
      habits: [{ id: 'h', name: 'Walk' }],
      days: {
        [DAY]: {
          water: 8,
          sleep: 7,
          mood: 3,
          move: 29,
          habits: ['h', 'gone'],
          top: [
            { text: 'Deck', done: true },
            { text: '', done: true },
          ],
        },
        '2026-12-21': { water: 8, habits: ['h'] },
      },
    }
    const planner = [
      { id: 'p', date: DAY, title: 'Yoga', kind: 'task' as const, done: true },
      { id: 'q', date: '2026-12-21', title: 'Old', kind: 'task' as const, done: true },
    ]
    const state = { ...base, orbit, planner, tasks: [{ ...task('t', true), doneOn: DAY }] }
    expect(earned(state, state, DAY).map(a => a.key)).toEqual([
      `open:${DAY}`,
      'task:t',
      'plan:p',
      `top:${DAY}:0`,
      `habit:${DAY}:h`,
      `care:${DAY}:water`,
      `care:${DAY}:sleep`,
    ])
    expect(pointsToday(state, DAY)).toBe(35)
  })
  it('pays for a goal as it is reached and for last month kept in budget', () => {
    const g = { id: 'g', name: 'Goa', target: 100, saved: 40 }
    expect(kinds(earned({ tasks: [], goals: [g] }, { ...base, goals: [{ ...g, saved: 100 }] }, DAY))).toContain('goal')
    expect(kinds(earned(none, { ...base, goals: [{ ...g, saved: 100 }] }, DAY))).not.toContain('goal')
    const nov = Array.from({ length: 5 }, (_, i) => spend(`n${i}`, `2026-11-0${i + 1}`))
    expect(earned(none, { ...base, budgets: { food: 500 }, txns: nov }, DAY).map(a => a.key)).toContain('budget:2026-11')
    expect(kinds(earned(none, { ...base, budgets: { food: 499 }, txns: nov }, DAY))).not.toContain('budget')
    expect(kinds(earned(none, { ...base, budgets: { food: 500 }, txns: nov.slice(1) }, DAY))).not.toContain('budget')
  })
})

describe('streaks, weeks and levels', () => {
  it('keeps a streak alive until the day is over, across a month end', () => {
    expect(streaks(['2026-11-29', '2026-11-30', '2026-12-01'], '2026-12-02')).toEqual({ current: 3, best: 3 })
    expect(streaks(['2026-11-29', '2026-11-30', '2026-12-01'], '2026-12-03')).toEqual({ current: 0, best: 3 })
    expect(streaks([], DAY)).toEqual({ current: 0, best: 0 })
  })
  it('starts weeks on Monday', () => {
    expect(weekStart('2026-12-22')).toBe('2026-12-21')
    expect(weekStart('2026-12-27')).toBe('2026-12-21')
    expect(weekStart('2026-12-28')).toBe('2026-12-28')
  })
  it('levels up at 100, 300, 600', () => {
    expect([0, 99, 100, 299, 300, 600].map(p => levelOf(p).level)).toEqual([1, 1, 2, 2, 3, 4])
  })
  it('caps badge progress at what is needed', () => {
    expect(badges({ goal: 4 }, 9).find(b => b.id === 'goal')).toMatchObject({ have: 1, need: 1 })
    expect(badges({}, 9).find(b => b.id === 'week')).toMatchObject({ have: 7, need: 7 })
  })
})

describe('board names', () => {
  it('takes names in any script and refuses markup, blanks and long ones', () => {
    expect(boardName('  Asha   R. ')).toBe('Asha R.')
    expect(boardName('हनीएल')).toBe('हनीएल')
    for (const bad of ['', 'x', '12', '<b>Hi</b>', 'a'.repeat(25), 'hi\u202eevil', 7]) expect(boardName(bad)).toBeNull()
  })
})
