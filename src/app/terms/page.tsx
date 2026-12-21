import type { Metadata } from 'next'
import Link from 'next/link'
import { LegalPage, Section } from '@/components/legal-page'

export const metadata: Metadata = { title: 'Terms of Use · Orby' }

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms of Use"
      intro="These are the rules for using Orby. By creating an account you agree to them and to the Privacy Policy."
    >
      <Section title="Who can use Orby">
        <p>You must be 18 or older and give true details when you sign up. One account is for one person.</p>
      </Section>
      <Section title="What Orby is, and isn't">
        <p>
          Orby helps you keep track of your money, plans and habits. It is{' '}
          <strong>not a bank, a payment service or a financial adviser</strong>. Nothing in Orby is investment, tax or legal advice. Market
          prices and holdings may be delayed or wrong; check with the source before acting on them. Orby never moves money: UPI links open
          your own payment app, where you decide.
        </p>
      </Section>
      <Section title="Your data">
        <p>
          What you enter is yours. You let Orby store and process it only to run the app for you, as the{' '}
          <Link href="/privacy" className="font-semibold text-text underline">
            Privacy Policy
          </Link>{' '}
          explains. Keep your password and app lock PIN to yourself; you are responsible for what happens in your account.
        </p>
      </Section>
      <Section title="Fair use">
        <ul>
          <li>Don&apos;t try to break into Orby, other people&apos;s accounts, or overload the service.</li>
          <li>Don&apos;t use Orby for anything unlawful, or to store other people&apos;s data without their permission.</li>
          <li>Leaderboards and shared features must stay friendly: no cheating, offensive names or harassment.</li>
        </ul>
        <p>We may suspend accounts that break these rules.</p>
      </Section>
      <Section title="The service">
        <p>
          Orby is provided as it is. We work to keep it running and your data safe, but we can&apos;t promise it will never be down or
          wrong. Keep your own backup (Settings › Your data). To the extent the law allows, Orby is not liable for losses from relying on
          it.
        </p>
      </Section>
      <Section title="Ending">
        <p>
          You can delete your account at any time in Settings. If Orby ever shuts down, you will get notice and time to download your data.
        </p>
      </Section>
      <Section title="Law">
        <p>These terms are governed by the laws of India.</p>
      </Section>
    </LegalPage>
  )
}
