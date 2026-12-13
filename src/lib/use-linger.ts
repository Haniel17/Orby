import { useEffect, useState } from 'react'

// Keeps the last thing a sheet showed on screen for as long as the sheet takes to slide away (globals.css .sheet),
// then lets it go, so the closing sheet never goes blank and the next opening still starts from a fresh form.
export function useLinger<T>(value: T, ms = 300): T {
  const [kept, setKept] = useState(value)
  // Remembering the latest shown value during render, React's pattern for state that follows a prop.
  if (value && value !== kept) setKept(value)
  useEffect(() => {
    if (value) return
    const t = setTimeout(() => setKept(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return value || kept
}
