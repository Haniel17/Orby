import type { Category } from './types'

export const CATEGORY_LABEL: Record<Category, string> = {
  petrol: 'Petrol',
  food: 'Food',
  'going-out': 'Going out',
  shopping: 'Shopping',
  travel: 'Travel',
  rent: 'Rent',
  subscriptions: 'Subscriptions',
  salary: 'Salary',
  'extra-income': 'Extra income',
  other: 'Other',
}

// Petrol first: it is the most frequent expense and drives the litres field.
export const EXPENSE_CATEGORIES: Category[] = ['petrol', 'food', 'going-out', 'shopping', 'travel', 'rent', 'subscriptions', 'other']
export const INCOME_CATEGORIES: Category[] = ['salary', 'extra-income']
