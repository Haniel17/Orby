import type { CSSProperties } from 'react'

// A number whose digits roll to their new value like an odometer (orbit.css .roll). Read out as one plain number.
export function Roll({ value }: { value: string | number }) {
  const text = String(value)
  return (
    <span translate="no" className="inline-flex">
      <span className="sr-only">{text}</span>
      <span aria-hidden="true" className="roll">
        {[...text].map((c, i) => {
          // Keyed from the right, so the units stay the units when a digit is added.
          const key = text.length - i
          return /\d/.test(c) ? (
            <span key={key} className="roll-digit">
              <span style={{ '--d': c } as CSSProperties}>
                {'0123456789'.split('').map(d => (
                  <span key={d}>{d}</span>
                ))}
              </span>
            </span>
          ) : (
            <span key={key}>{c}</span>
          )
        })}
      </span>
    </span>
  )
}
