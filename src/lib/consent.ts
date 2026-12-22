// The version of the Privacy Policy and Terms a person agreed to. Change it when either page changes in a way people
// must agree to again: everyone is asked once more on their next open (components/consent-gate.tsx).
export const CONSENT_VERSION = '2026-12-22.4'
export const POLICY_DATE = '22 December 2026'

// Notice under the DPDP Act 2023: what is collected, why, and the person's rights, said where consent is asked.
export const CONSENT_POINTS = [
  'Orby keeps your name, email and what you enter (money, tasks, plans, and in Orbit your sleep, mood, habits, books, pictures and notes) to run the app for you, on every device you sign in on.',
  'Card and account numbers are never stored: only the last 4 digits.',
  'Other people never see your accounts or spending. The daily puzzle’s board shows your first name, last initial and picture. If you choose to join, the leaderboard shows the name you pick and your points, which finishing tasks, habits and other things you log adds to, and a shared goal shows its members what you put in.',
  'Nothing is sold or shown to advertisers. Usage stats are anonymous and use no cookies. If something breaks, a report of the fault, without your name, email or amounts, goes to Sentry so it can be fixed.',
  'You can download all your data, correct it, or delete your account at any time in Settings.',
]

// Who to write to with a privacy question or complaint. Set GRIEVANCE_EMAIL in Vercel; until then people are pointed
// to the in-app options, which cover access, correction and erasure.
export const grievanceEmail = () => process.env.GRIEVANCE_EMAIL?.trim() || null

// Days between asking to delete an account and it being erased (lib/privacy.ts); signing in before then keeps it.
export const DELETE_AFTER_DAYS = 7
