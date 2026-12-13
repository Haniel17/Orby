import type { Metadata } from 'next'
import { TasksScreen } from '@/components/tasks-screen'

export const metadata: Metadata = { title: 'Tasks · Orby' }

export default function TasksPage() {
  return <TasksScreen />
}
