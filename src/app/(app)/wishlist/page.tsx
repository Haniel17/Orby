import type { Metadata } from 'next'
import { ModuleRoute } from '@/components/module-route'
import { WishlistScreen } from '@/components/wishlist-screen'

export const metadata: Metadata = { title: 'Wishlist · Orby' }

export default function WishlistPage() {
  return (
    <ModuleRoute module="wishlist" title="Wishlist">
      <WishlistScreen />
    </ModuleRoute>
  )
}
