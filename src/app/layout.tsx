import type { Metadata, Viewport } from 'next'
import { Plus_Jakarta_Sans } from 'next/font/google'
import { OrbyProvider } from '@/lib/store'
import './globals.css'

// themes.css points --font-sans at this.
const jakarta = Plus_Jakarta_Sans({ variable: '--font-jakarta', subsets: ['latin'] })

export const metadata: Metadata = {
  title: 'Orby',
  description: 'Your money and your month, in one place.',
  // Added to an iPhone's Home Screen, Orby runs full screen with its own name; the status bar keeps the cream theme
  // colour, so nothing on the page sits under the clock.
  appleWebApp: { title: 'Orby', statusBarStyle: 'default' },
}

// viewportFit cover lets the bottom bar sit in the home-indicator area, padded by env(safe-area-inset-bottom).
export const viewport: Viewport = {
  viewportFit: 'cover',
  // The browser bar and status bar match the page in light and in dark mode.
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f6f1e5' },
    { media: '(prefers-color-scheme: dark)', color: '#12110e' },
  ],
}

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en" className={`${jakarta.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        <OrbyProvider>{children}</OrbyProvider>
      </body>
    </html>
  )
}
