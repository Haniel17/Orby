import nodemailer, { type Transporter } from 'nodemailer'

// Server only. Sends through the owner's Gmail with an app password (Google Account → Security → App passwords), both
// set only in Vercel: GMAIL_USER and GMAIL_APP_PASSWORD. Without them nothing is sent and callers carry on.
// shortcut: Gmail allows about 500 emails a day and may file them as spam for others; move to a sending service with
// its own domain before that limit is near.

let transport: Transporter | null = null

export const mailReady = () => Boolean(process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD)

export async function sendMail(to: string, subject: string, text: string) {
  if (!mailReady()) throw new Error('Email is not set up.')
  transport ??= nodemailer.createTransport({
    service: 'gmail',
    pool: true,
    auth: { user: process.env.GMAIL_USER, pass: process.env.GMAIL_APP_PASSWORD },
    // Plain text messages only: nothing here may read files or fetch URLs.
    disableFileAccess: true,
    disableUrlAccess: true,
  })
  await transport.sendMail({ from: { name: 'Orby', address: process.env.GMAIL_USER! }, to, subject, text })
}
