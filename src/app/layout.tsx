import type { Metadata, Viewport } from 'next'
import { Plus_Jakarta_Sans } from 'next/font/google'
import { Analytics } from '@vercel/analytics/next'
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
    // The script adds theme-light or theme-dark before the first paint, so React leaves that class alone.
    <html lang="en" className={`${jakarta.variable} h-full antialiased`} suppressHydrationWarning>
      <head>
        {/* The look chosen in Menu, kept on this device by ThemeSync (theme-sync.tsx), applied before anything shows. */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var t=localStorage.getItem('orby:theme');if(t!=='system')document.documentElement.classList.add(t==='dark'?'theme-dark':'theme-light')}catch(e){}`,
          }}
        />
      </head>
      <body className="min-h-full flex flex-col">
        {children}
        {/* Cookie-free page counts (Vercel Web Analytics): no names, emails or amounts; see /privacy. */}
        <Analytics />
      </body>
    </html>
  )
}
