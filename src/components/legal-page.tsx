import Link from 'next/link'
import type { ReactNode } from 'react'
import { Logo } from '@/components/nav'
import { POLICY_DATE } from '@/lib/consent'

// The Privacy Policy and Terms: open to anyone, signed in or not, in the app's own look.
export function LegalPage({ title, intro, children }: { title: string; intro: string; children: ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col gap-8 px-5 py-10 text-text md:py-16">
      <header className="flex flex-col gap-4">
        <Link href="/home" className="w-fit rounded-pill" aria-label="Orby home">
          <Logo size={44} />
        </Link>
        <div>
          <h1 className="text-3xl font-bold tracking-tight md:text-4xl">{title}</h1>
          <p className="mt-1 text-sm text-muted">Last updated {POLICY_DATE}</p>
        </div>
        <p className="text-lg text-muted">{intro}</p>
      </header>
      <div className="flex flex-col gap-4">{children}</div>
      <nav className="flex flex-wrap gap-x-5 gap-y-2 border-t border-border pt-6 text-sm font-semibold text-muted">
        <Link href="/privacy" className="hover:text-text">
          Privacy Policy
        </Link>
        <Link href="/terms" className="hover:text-text">
          Terms of Use
        </Link>
        <Link href="/home" className="hover:text-text">
          Back to Orby
        </Link>
      </nav>
    </main>
  )
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-card bg-surface p-5 md:p-6">
      <h2 className="text-lg font-semibold">{title}</h2>
      <div className="mt-2 flex flex-col gap-2 leading-relaxed text-muted [&_strong]:font-semibold [&_strong]:text-text [&_ul]:list-disc [&_ul]:pl-5">
        {children}
      </div>
    </section>
  )
}
