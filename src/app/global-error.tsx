'use client'

import { useEffect } from 'react'
import * as Sentry from '@sentry/nextjs'

// Shown only when the whole app fails to draw, so it brings its own page and relies on none of Orby's styles.
export default function GlobalError({ error }: { error: unknown }) {
  useEffect(() => {
    Sentry.captureException(error)
  }, [error])

  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: '100dvh',
          display: 'grid',
          placeContent: 'center',
          gap: 16,
          padding: 24,
          background: '#f6f1e5',
          color: '#141414',
          fontFamily: 'system-ui, sans-serif',
        }}
      >
        <h1 style={{ margin: 0, fontSize: 24 }}>Orby could not open.</h1>
        <p style={{ margin: 0 }}>Your data is safe. Try opening it again.</p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          style={{
            justifySelf: 'start',
            minHeight: 48,
            padding: '0 24px',
            border: 0,
            borderRadius: 999,
            background: '#141414',
            color: '#f6f1e5',
            font: 'inherit',
            fontWeight: 600,
          }}
        >
          Try again
        </button>
      </body>
    </html>
  )
}
