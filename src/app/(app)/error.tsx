'use client'

import { useEffect } from 'react'
import * as Sentry from '@sentry/nextjs'

// Error boundary for the app shell: a render error shows this instead of a blank screen, and the nav stays usable.
// Uses `retry`, which re-renders the segment (the docs for this Next version recommend it over `reset`).
export default function AppError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error)
    Sentry.captureException(error)
  }, [error])

  return (
    <div role="alert" className="flex max-w-prose flex-col gap-4">
      <h1 className="text-2xl font-semibold text-text">Something went wrong on this page.</h1>
      <p className="text-base text-muted">Try again. If it keeps happening, open another page from the menu.</p>
      <button
        type="button"
        onClick={() => retry()}
        className="self-start rounded-pill bg-accent px-5 py-2.5 text-sm font-semibold text-on-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        Try again
      </button>
    </div>
  )
}
