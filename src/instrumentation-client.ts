import * as Sentry from '@sentry/nextjs'
import { safeEvent, SENTRY_DSN, SENTRY_OPTIONS } from '@/lib/errors'

// Browser errors go to Sentry once NEXT_PUBLIC_SENTRY_DSN is set in Vercel; without it nothing is sent.
// Only what catches errors is switched on: no page tracking, sessions, recordings or breadcrumbs.
const KEEP = ['EventFilters', 'InboundFilters', 'FunctionToString', 'BrowserApiErrors', 'GlobalHandlers', 'LinkedErrors', 'Dedupe']
const MOST = 10 // per visit, so one error repeating cannot use up the month's allowance
let sent = 0

if (SENTRY_DSN)
  Sentry.init({
    ...SENTRY_OPTIONS,
    integrations: all => all.filter(i => KEEP.includes(i.name) || i.name === 'NextjsClientStackFrameNormalization'),
    beforeSend: event => (++sent > MOST ? null : safeEvent(event, location.pathname, navigator.userAgent)),
  })
