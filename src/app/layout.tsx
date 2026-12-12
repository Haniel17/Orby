import type { Metadata } from 'next'
import { Chakra_Petch, IBM_Plex_Sans, Manrope, Nunito, Quicksand } from 'next/font/google'
import { connection } from 'next/server'
import { OrbyProvider } from '@/lib/store'
import { THEME_INIT_SCRIPT } from '@/lib/themes'
import { ThemeProvider } from '@/lib/use-theme'
import './globals.css'

// Each theme points --font-sans at one of these (see themes.css).
const manrope = Manrope({ variable: '--font-manrope', subsets: ['latin'] })
const quicksand = Quicksand({ variable: '--font-quicksand', subsets: ['latin'] })
const ibmPlexSans = IBM_Plex_Sans({ variable: '--font-ibm-plex-sans', subsets: ['latin'], weight: ['400', '500', '600', '700'] })
const chakraPetch = Chakra_Petch({ variable: '--font-chakra-petch', subsets: ['latin'], weight: ['400', '500', '600', '700'] })
const nunito = Nunito({ variable: '--font-nunito', subsets: ['latin'] })

// Routes render per request (see connection() below), so navigations into the app block rather than stream instantly.
export const instant = false

export const metadata: Metadata = {
  title: 'Orby',
  description: 'Your money and your month, in one place.',
}

export default async function RootLayout({ children }: LayoutProps<'/'>) {
  // The store seeds sample data from today's date, which must be evaluated per request, not at build time.
  await connection()
  const fontVars = [manrope, quicksand, ibmPlexSans, chakraPetch, nunito].map((f) => f.variable).join(' ')
  return (
    <html lang="en" suppressHydrationWarning className={`${fontVars} h-full antialiased`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-full flex flex-col">
        <ThemeProvider>
          <OrbyProvider>{children}</OrbyProvider>
        </ThemeProvider>
      </body>
    </html>
  )
}
