import type { MetadataRoute } from 'next'

// Added to the Home Screen, Orby opens full screen like an app: no address bar, no browser toolbar.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Orby',
    short_name: 'Orby',
    description: 'Your money and your month, in one place.',
    start_url: '/home',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#020409', // the phone's own launch screen matches the opening animation's black
    theme_color: '#f6f1e5',
    icons: [
      { src: '/icon/192', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icon/512', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icon/512', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
}
