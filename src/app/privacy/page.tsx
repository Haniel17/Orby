import type { Metadata } from 'next'
import { LegalPage, Section } from '@/components/legal-page'
import { grievanceEmail } from '@/lib/consent'
import { viaResend } from '@/lib/mailer'

export const metadata: Metadata = { title: 'Privacy Policy · Orby' }

export default function PrivacyPage() {
  const email = grievanceEmail()
  return (
    <LegalPage
      title="Privacy Policy"
      intro="Orby is a personal app for your money and your month. This page says, in plain words, what Orby keeps, why, who helps run it, and what you can do about it. It follows India's Digital Personal Data Protection Act, 2023."
    >
      <Section title="What Orby keeps">
        <ul>
          <li>
            <strong>Your account:</strong> name, email, a scrambled (hashed) form of your password, and an optional profile picture.
          </li>
          <li>
            <strong>What you enter:</strong> accounts, transactions, budgets, bills, goals, tasks, plans, workouts and wishes.
          </li>
          <li>
            <strong>Orbit:</strong> the water, sleep, movement, reading, mood, energy, breathing, habits, books, countdowns, vision board
            pictures, ideas and daily lines you choose to log. They are only there to show you your own days; nobody else sees them (if you
            join the leaderboard, finishing them adds to your points, and only the points show), and you can switch Orbit off in Settings.
            If you use its microphone button, your browser&apos;s own speech service (Google&apos;s in Chrome, Apple&apos;s in Safari) turns
            your voice into text; Orby never receives the sound.
          </li>
          <li>
            <strong>Card and bank numbers are never stored.</strong> Only a nickname and the last 4 digits. Imported statements are masked
            on your device before anything is saved.
          </li>
          <li>
            <strong>Sign-in records:</strong> when and from which browser you signed in, to keep your account safe.
          </li>
          <li>
            <strong>Your app lock:</strong> a scrambled (hashed) form of the PIN, so it works on every device. Orby cannot read the PIN
            itself. Face ID and fingerprints never leave your device.
          </li>
          <li>
            <strong>Receipts and bank messages:</strong> a receipt photo, or a message you paste, is read on your device. The photo and the
            message are not kept or uploaded; only the entries you choose to save are. A message you share from Android&apos;s Share menu
            passes through Orby&apos;s server on its way back to your phone and is not stored. Orby cannot open your messages itself.
          </li>
          <li>
            <strong>On your device:</strong> a copy of your data, so Orby opens fast and works offline.
          </li>
        </ul>
      </Section>
      <Section title="What other people can see">
        <p>Never your accounts, transactions, tasks, plans or email address. Only this:</p>
        <ul>
          <li>
            <strong>Leaderboard:</strong> only if you join. Everyone who uses Orby can then see the name you pick, your points and level,
            and your picture if you turn that on. Points come from using Orby (tasks, habits, water and the like), never from amounts of
            money, and others cannot see what earned them. Leaving erases your name and points there.
          </li>
          <li>
            <strong>Shared goals:</strong> only if you start or join one. The people in a goal see your first name and last initial, and
            what you put into that goal. Leaving takes both away.
          </li>
          <li>
            <strong>Trail:</strong> the daily puzzle&apos;s board lists everyone with an account: first name and last initial, profile
            picture if you added one, and your time if you solved it.
          </li>
        </ul>
      </Section>
      <Section title="Why">
        <p>
          Only to run Orby for you: show your numbers, keep them in step across your devices, send the reminders you turn on, and keep your
          account secure. Orby does not sell your data, show ads, or use it to train anything.
        </p>
      </Section>
      <Section title="Usage stats">
        <p>
          Orby counts which pages are opened, using Vercel Web Analytics. It uses no cookies, does not follow you across sites, and never
          records amounts, names, emails or anything you type. It only tells us which parts of Orby people use, so we know what to improve.
        </p>
      </Section>
      <Section title="Error reports">
        <p>
          When something in Orby breaks, a report goes to Sentry so we can fix it: the kind of error, the page and the piece of code it
          happened in, the time, and your browser and device type. It leaves out who you are and what you entered: no name, email, account
          ID, amounts or notes, and no recording of your screen. Your browser sends it straight to Sentry, which is told not to keep your IP
          address.
        </p>
      </Section>
      <Section title="Who helps run Orby">
        <ul>
          <li>
            <strong>Vercel</strong> hosts the app (servers in Singapore).
          </li>
          <li>
            <strong>Neon</strong> stores your account and data in a database.
          </li>
          <li>
            <strong>{viaResend() ? 'Resend (United States)' : 'Google (Gmail)'}</strong> sends Orby&apos;s emails: confirming your address,
            resetting your password and the reminders you turn on.
          </li>
          <li>
            <strong>Sentry</strong> receives error reports, as described above.
          </li>
        </ul>
        <p>They process data only to provide these services to Orby. Your data may be stored outside India, as the Act allows.</p>
      </Section>
      <Section title="How long">
        <p>
          As long as you keep your account. When you delete it, everything is erased 7 days later (the wait lets you change your mind). Our
          providers&apos; safety backups roll over within 30 days. Records of reminder emails sent are cleared after 60 days.
        </p>
      </Section>
      <Section title="Your rights">
        <ul>
          <li>
            <strong>See and take your data:</strong> Settings › Your data › Download backup.
          </li>
          <li>
            <strong>Correct it:</strong> edit anything in the app at any time.
          </li>
          <li>
            <strong>Erase it:</strong> Settings › Account › Delete account.
          </li>
          <li>
            <strong>Withdraw consent:</strong> delete your account; withdrawing is as easy as giving consent.
          </li>
          <li>
            <strong>Nominate someone</strong> to act for you if you die or cannot, and <strong>raise a complaint</strong>
            {email ? (
              <>
                {' '}
                with our Grievance Officer at{' '}
                <a className="font-semibold text-text underline" href={`mailto:${email}`}>
                  {email}
                </a>
                . We reply within 30 days.
              </>
            ) : (
              <> by replying to any email from Orby. We reply within 30 days.</>
            )}{' '}
            If you are not satisfied, you may complain to the Data Protection Board of India.
          </li>
        </ul>
      </Section>
      <Section title="Security">
        <p>
          Everything travels encrypted (HTTPS). Passwords are hashed, sign-in attempts are rate-limited, and you can add an app lock with a
          PIN or Face ID. If a breach ever affects you, we will tell you and the Data Protection Board as the Act requires.
        </p>
      </Section>
      <Section title="Children">
        <p>Orby is for people aged 18 and over. We do not knowingly keep data about children.</p>
      </Section>
      <Section title="Changes">
        <p>If this policy changes in a way that matters, Orby will ask you to agree again the next time you open it.</p>
      </Section>
    </LegalPage>
  )
}
