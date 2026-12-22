import { useSyncExternalStore } from 'react'
import type { LeaderboardPayload } from '@/app/api/leaderboard/route'

// The last answer from the leaderboard, shared by the screens that show it. Null until something has asked.
let last: LeaderboardPayload | null = null
const watchers = new Set<() => void>()
const watch = (f: () => void) => (watchers.add(f), () => void watchers.delete(f))
export const useBoard = () =>
  useSyncExternalStore(
    watch,
    () => last,
    () => null,
  )

// Asks for the board, or sends a join, leave or change and gets it back.
export async function callBoard(body?: object): Promise<LeaderboardPayload> {
  const res = await fetch('/api/leaderboard', {
    cache: 'no-store',
    ...(body && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  }).catch(() => null)
  const reply = await res?.json().catch(() => null)
  if (!res?.ok || !reply) throw new Error(reply?.error ?? 'Could not reach the leaderboard. Check your connection and try again.')
  last = reply as LeaderboardPayload
  watchers.forEach(f => f())
  return last
}
