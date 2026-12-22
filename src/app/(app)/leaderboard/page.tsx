import type { Metadata } from 'next'
import { LeaderboardScreen } from '@/components/leaderboard-screen'

export const metadata: Metadata = { title: 'Leaderboard · Orby' }

export default function LeaderboardPage() {
  return <LeaderboardScreen />
}
