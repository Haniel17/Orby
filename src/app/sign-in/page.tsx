import type { Metadata } from 'next'
import { Logo } from '@/components/nav'
import { SignInForm } from '@/components/sign-in-form'

export const metadata: Metadata = { title: 'Sign in · Orby' }

export default function SignInPage() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-8 px-5 py-10">
      <div className="flex flex-col items-center gap-3 text-center">
        <Logo size={88} />
        <h1 className="text-3xl font-bold tracking-tight text-text">Welcome to Orby</h1>
        <p className="max-w-xs text-muted">Your money and your month, in one place, on every device you sign in on.</p>
      </div>
      <SignInForm />
    </main>
  )
}
