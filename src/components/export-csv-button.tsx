'use client'

import { Download } from 'lucide-react'
import { localToday } from '@/lib/money'
import { useOrby } from '@/lib/store'
import { transactionsCsv } from '@/lib/transactions'

// Builds the file on this device and saves it; nothing is uploaded anywhere.
export function ExportCsvButton({ className = '' }: { className?: string }) {
  const { state } = useOrby()
  const download = () => {
    // The BOM makes Excel read ₹ and other non-ASCII text as UTF-8.
    const blob = new Blob(['﻿', transactionsCsv(state.txns, state.accounts)], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `orby-transactions-${localToday().toISOString().slice(0, 10)}.csv`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  return (
    <button
      type="button"
      onClick={download}
      disabled={state.txns.length === 0}
      className={`inline-flex h-11 items-center gap-2 rounded-pill bg-accent px-5 text-sm font-semibold text-on-accent transition-opacity disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${className}`}
    >
      <Download aria-hidden="true" className="size-4" />
      Export CSV
    </button>
  )
}
