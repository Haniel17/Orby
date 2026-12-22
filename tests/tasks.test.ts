import { describe, expect, it } from 'vitest'
import { checkTaskInput, isTask, localNow, reminderStatus, sortTasks, toTask, weekProgress } from '@/lib/tasks'
import { orbyStoreReducer, readState, sampleState } from '@/lib/store'

describe('checkTaskInput', () => {
  it('needs a title of at most 120 characters', () => {
    expect(checkTaskInput({ title: '  ' })?.field).toBe('title')
    expect(checkTaskInput({ title: 'x'.repeat(121) })?.field).toBe('title')
    expect(checkTaskInput({ title: 'Pay rent' })).toBeNull()
  })

  it('checks the due date and the reminder time', () => {
    expect(checkTaskInput({ title: 'a', due: '2026-02-31' })?.field).toBe('due')
    expect(checkTaskInput({ title: 'a', remindAt: '2026-12-14 09:00' })?.field).toBe('remindAt')
    expect(checkTaskInput({ title: 'a', remindAt: '2026-12-14T25:00' })?.field).toBe('remindAt')
    expect(checkTaskInput({ title: 'a', due: '2026-12-14', remindAt: '2026-12-14T09:30' })).toBeNull()
  })
})

describe('reminderStatus', () => {
  const task = toTask('t1', { title: 'Call bank', remindAt: '2026-12-13T15:00' }, '2026-12-13')
  it('is due once the reminder time has passed, and only while the task is open', () => {
    expect(reminderStatus(task, '2026-12-13T14:59')).toBe('set')
    expect(reminderStatus(task, '2026-12-13T15:00')).toBe('due')
    expect(reminderStatus({ ...task, done: true }, '2026-12-13T16:00')).toBe('none')
    expect(reminderStatus({ ...task, remindAt: undefined }, '2026-12-13T16:00')).toBe('none')
  })
})

describe('localNow', () => {
  it('formats the local wall-clock minute', () => {
    expect(localNow(new Date(2026, 11, 3, 7, 5))).toBe('2026-12-03T07:05')
  })
})

describe('sortTasks', () => {
  it('puts open tasks first, then by due date (undated last), then newest', () => {
    const a = toTask('a', { title: 'a' }, '2026-12-10')
    const b = toTask('b', { title: 'b', due: '2026-12-20' }, '2026-12-01')
    const c = toTask('c', { title: 'c', due: '2026-12-15' }, '2026-12-01')
    const d = { ...toTask('d', { title: 'd', due: '2026-12-01' }, '2026-12-01'), done: true }
    const e = toTask('e', { title: 'e' }, '2026-12-12')
    expect(sortTasks([a, b, c, d, e]).map(t => t.id)).toEqual(['c', 'b', 'e', 'a', 'd'])
  })
})

describe('task reducer actions', () => {
  const base = { ...sampleState(new Date(Date.UTC(2026, 11, 13))), tasks: [] }

  it('adds, toggles, edits and removes a task', () => {
    let s = orbyStoreReducer(base, { type: 'addTask', id: 't1', today: '2026-12-13', entry: { title: ' Buy milk ' } })!
    expect(s.tasks).toEqual([{ id: 't1', title: 'Buy milk', done: false, createdAt: '2026-12-13' }])
    s = orbyStoreReducer(s, { type: 'toggleTask', id: 't1', today: '2026-12-14' })!
    expect(s.tasks[0].done).toBe(true)
    s = orbyStoreReducer(s, { type: 'updateTask', id: 't1', entry: { title: 'Buy oat milk', remindAt: '2026-12-14T08:00' } })!
    expect(s.tasks[0]).toMatchObject({ title: 'Buy oat milk', remindAt: '2026-12-14T08:00', done: true, doneOn: '2026-12-14' })
    s = orbyStoreReducer(s, { type: 'removeTask', id: 't1' })!
    expect(s.tasks).toEqual([])
  })

  it('ignores an invalid task', () => {
    const s = orbyStoreReducer(base, { type: 'addTask', id: 't1', today: '2026-12-13', entry: { title: '' } })
    expect(s).toBe(base)
  })
})

describe('loading tasks', () => {
  it('gives data saved before tasks existed an empty list', () => {
    const { tasks, ...old } = sampleState(new Date(Date.UTC(2026, 11, 13)))
    void tasks
    const read = readState(JSON.stringify(old))
    expect(read.recovered).toBe(false)
    expect(read.state.tasks).toEqual([])
  })

  it('rejects a malformed task', () => {
    expect(isTask({ id: 'a', title: 'x', done: 'no', createdAt: '2026-12-13' })).toBe(false)
    expect(isTask({ id: 'a', title: 'x', done: false, createdAt: '2026-12-13', remindAt: 'soon' })).toBe(false)
    expect(isTask({ id: 'a', title: 'x', done: false, createdAt: '2026-12-13', due: '2026-12-20' })).toBe(true)
  })
})

describe('weekProgress', () => {
  const t = (id: string, due: string | undefined, done: boolean) => ({
    id,
    title: id,
    done,
    createdAt: '2026-12-01T00:00',
    ...(due ? { due } : {}),
  })
  it('counts tasks due Monday to Sunday of the week', () => {
    // 2026-12-13 is a Sunday, so its week runs from Monday 7 December.
    const tasks = [t('a', '2026-12-07', true), t('b', '2026-12-13', false), t('c', '2026-12-14', true), t('d', undefined, true)]
    expect(weekProgress(tasks, '2026-12-13')).toEqual({ label: 'This week', done: 1, total: 2 })
  })
  it('falls back to every task when none is due that week', () => {
    expect(weekProgress([t('a', undefined, true), t('b', '2027-01-05', false)], '2026-12-13')).toEqual({
      label: 'All tasks',
      done: 1,
      total: 2,
    })
  })
})
