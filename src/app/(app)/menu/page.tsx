import type { Metadata } from 'next'
import { MenuScreen } from '@/components/menu-screen'

export const metadata: Metadata = { title: 'Menu · Orby' }

export default function MenuPage() {
  return <MenuScreen />
}
