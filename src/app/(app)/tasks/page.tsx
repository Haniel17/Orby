import type { Metadata } from 'next'
import { ModuleRoute } from '@/components/module-route'
import { TasksScreen } from '@/components/tasks-screen'

export const metadata: Metadata = { title: 'Tasks · Orby' }

export default function TasksPage() {
  return (
    <ModuleRoute module="tasks" title="Tasks">
      <TasksScreen />
    </ModuleRoute>
  )
}
