import type { Metadata } from 'next'
import { Logo } from '@/components/nav'
import { ResetPassword } from '@/components/reset-password'

export const metadata: Metadata = { title: 'Reset password · Orby' }

export default function ResetPasswordPage() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-8 px-5 py-10">
      <Logo size={88} />
      <ResetPassword />
    </main>
  )
}
