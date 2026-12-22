import nodemailer, { type Transporter } from 'nodemailer'

// Server only. Sends through Resend when RESEND_API_KEY (added by its Vercel integration) and MAIL_FROM (an address on a
// domain verified there) are both set. Otherwise through the owner's Gmail with an app password (Google Account →
// Security → App passwords): GMAIL_USER and GMAIL_APP_PASSWORD, about 500 emails a day. All are set only in Vercel.
// With neither, nothing is sent and callers carry on.

let transport: Transporter | null = null

export const viaResend = () => Boolean(process.env.RESEND_API_KEY && process.env.MAIL_FROM)
export const mailReady = () => viaResend() || Boolean(process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD)

export async function sendMail(to: string, subject: string, text: string) {
  if (!mailReady()) throw new Error('Email is not set up.')
  transport ??= nodemailer.createTransport({
    ...(viaResend()
      ? { host: 'smtp.resend.com', port: 465, secure: true, auth: { user: 'resend', pass: process.env.RESEND_API_KEY } }
      : { service: 'gmail', auth: { user: process.env.GMAIL_USER, pass: process.env.GMAIL_APP_PASSWORD } }),
    pool: true,
    // Plain text messages only: nothing here may read files or fetch URLs.
    disableFileAccess: true,
    disableUrlAccess: true,
  })
  await transport.sendMail({
    from: { name: 'Orby', address: (viaResend() ? process.env.MAIL_FROM : process.env.GMAIL_USER)! },
    to,
    subject,
    text,
  })
}
