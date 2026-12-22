import { isIsoDate } from './schedule'
import type { Budgets, Category, Goal, Transaction } from './types'

export const GOAL_NAME_MAX = 40

// Categories that money is spent in, so the ones a budget can be set for.
export const BUDGET_CATEGORIES: Category[] = ['food', 'going-out', 'shopping', 'petrol', 'travel', 'rent', 'subscriptions', 'other']

// Spending this calendar month (YYYY-MM of today) per category. Transfers between own accounts never count.
export function spentThisMonth(txns: Transaction[], today: string): Partial<Record<Category, number>> {
  const month = today.slice(0, 7)
  const out: Partial<Record<Category, number>> = {}
  for (const t of txns) if (t.type === 'expense' && t.date.startsWith(month)) out[t.category] = (out[t.category] ?? 0) + t.amount
  return out
}

export type BudgetLine = { category: Category; limit: number; spent: number; left: number; ratio: number }

// One line per category with a limit, the most used first.
export function budgetLines(budgets: Budgets, txns: Transaction[], today: string): BudgetLine[] {
  const spent = spentThisMonth(txns, today)
  return BUDGET_CATEGORIES.filter(c => (budgets[c] ?? 0) > 0)
    .map(c => {
      const limit = budgets[c]!
      const s = spent[c] ?? 0
      return { category: c, limit, spent: s, left: limit - s, ratio: s / limit }
    })
    .sort((a, b) => b.ratio - a.ratio)
}

export type GoalInput = { name: string; target: number; due?: string }
export type GoalError = { field: 'name' | 'target' | 'due'; message: string }

export function checkGoalInput(i: GoalInput, today: string): GoalError | null {
  const name = i.name.trim()
  if (name === '') return { field: 'name', message: 'Name your goal, like "Trip to Goa".' }
  if (name.length > GOAL_NAME_MAX) return { field: 'name', message: `Keep it to ${GOAL_NAME_MAX} characters.` }
  if (!Number.isSafeInteger(i.target) || i.target <= 0) return { field: 'target', message: 'Enter how much you want to save.' }
  if (i.due !== undefined && (!isIsoDate(i.due) || i.due <= today))
    return { field: 'due', message: 'Pick a date after today, or leave it empty.' }
  return null
}

export function toGoal(id: string, i: GoalInput): Goal {
  return { id, name: i.name.trim(), target: i.target, saved: 0, ...(i.due ? { due: i.due } : {}) }
}

// Puts money in (positive) or takes it out (negative); the saved amount never drops below 0.
export const moveGoalMoney = (g: Goal, amount: number): Goal => ({ ...g, saved: Math.max(0, g.saved + amount) })

// What to set aside each month to reach the target by its date: null without a date or once reached.
// Months are counted from today's month to the due month, at least 1.
export function monthlyToReach(g: Goal, today: string): number | null {
  if (!g.due || g.saved >= g.target) return null
  const [ty, tm] = today.split('-').map(Number)
  const [dy, dm] = g.due.split('-').map(Number)
  const months = Math.max(1, (dy - ty) * 12 + (dm - tm))
  return Math.ceil((g.target - g.saved) / months)
}
