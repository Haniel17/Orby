'use client'

import Link from 'next/link'
import { useEffect, useRef, useState, type ChangeEvent, type ReactNode } from 'react'
import { ArchiveRestore, FileText, HardDriveDownload, Trash2, X, type LucideIcon } from 'lucide-react'
import { authClient } from '@/lib/auth-client'
import { DELETE_AFTER_DAYS } from '@/lib/consent'
import { localToday } from '@/lib/money'
import { BACKUP_MAX_BYTES, backupFile, forgetThisDevice, readBackup } from '@/lib/saved-state'
import { useOrby } from '@/lib/store'
import { useLinger } from '@/lib/use-linger'

type TileFn = (p: { Icon: LucideIcon; tone: string }) => ReactNode
const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent'
const pill = `inline-flex min-h-10 shrink-0 items-center gap-2 rounded-pill px-4 text-sm font-semibold disabled:opacity-50 ${focusRing}`

function useDownloadBackup() {
  const { backup } = useOrby()
  return () => {
    const day = localToday().toISOString().slice(0, 10)
    const url = URL.createObjectURL(new Blob([backupFile(backup(), new Date())], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `orby-backup-${day}.json`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
}

// Everything in one file, made on this device; and putting a file like that back, on every device.
export function BackupRow({ Tile }: { Tile: TileFn }) {
  const { restore } = useOrby()
  const download = useDownloadBackup()
  const input = useRef<HTMLInputElement>(null)
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null)

  async function choose(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = '' // the same file can be chosen again
    if (!file) return
    if (file.size > BACKUP_MAX_BYTES) return setNote({ ok: false, text: 'That file is too big to be an Orby backup.' })
    const next = readBackup(await file.text())
    if (!next) return setNote({ ok: false, text: 'That isn’t an Orby backup, or it is damaged. Nothing was changed.' })
    const n = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`
    const what = `${n(next.txns.length, 'transaction')}, ${n(next.accounts.length, 'account')}, ${n(next.goals.length, 'goal')} and ${n(next.tasks.length, 'task')}`
    if (!window.confirm(`Restore this backup? It has ${what}. Everything in Orby now is replaced, on every device.`)) return
    restore(next)
    setNote({ ok: true, text: `Restored ${what}.` })
  }

  return (
    <div className="flex flex-col gap-3 p-3">
      <div className="flex items-start gap-3">
        <Tile Icon={HardDriveDownload} tone="bg-pastel-3" />
        <span className="min-w-0 flex-1">
          <span className="block font-semibold text-text">Full backup</span>
          <span className="block text-sm text-muted">Everything in Orby as one file. Keep it safe; restore it any time.</span>
        </span>
      </div>
      <div className="flex flex-wrap gap-2 pl-[3.25rem]">
        <button type="button" onClick={download} className={`${pill} bg-accent text-on-accent`}>
          <HardDriveDownload aria-hidden="true" className="size-4" />
          Download backup
        </button>
        <button type="button" onClick={() => input.current?.click()} className={`${pill} bg-surface-2 text-text`}>
          <ArchiveRestore aria-hidden="true" className="size-4" />
          Restore
        </button>
        <input
          ref={input}
          type="file"
          accept="application/json,.json"
          onChange={choose}
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
        />
      </div>
      {note && (
        <p role="status" className={`pl-[3.25rem] text-sm font-medium ${note.ok ? 'text-success' : 'text-danger'}`}>
          {note.text}
        </p>
      )}
    </div>
  )
}

export function LegalRow({ Tile }: { Tile: TileFn }) {
  return (
    <div className="flex min-h-14 flex-wrap items-center gap-3 px-3 py-2.5">
      <Tile Icon={FileText} tone="bg-pastel-4" />
      <span className="min-w-48 flex-1">
        <span className="block font-semibold text-text">Privacy and terms</span>
        <span className="block text-sm text-muted">What Orby keeps, why, and your rights</span>
      </span>
      <span className="flex shrink-0 gap-2 max-sm:ml-[3.25rem]">
        <Link href="/privacy" className={`${pill} bg-surface-2 text-text`}>
          Privacy
        </Link>
        <Link href="/terms" className={`${pill} bg-surface-2 text-text`}>
          Terms
        </Link>
      </span>
    </div>
  )
}

// Deleting asks twice (a sheet, then typing DELETE), offers a backup first, and leaves 7 days to change your mind.
export function DeleteAccountRow({ Tile }: { Tile: TileFn }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDialogElement>(null)
  const shown = useLinger(open)
  useEffect(() => {
    const d = ref.current
    if (open && d && !d.open) d.showModal()
    if (!open && d?.open) d.close()
  }, [open])
  return (
    <div className="flex min-h-14 items-center gap-3 px-3 py-2.5">
      <Tile Icon={Trash2} tone="bg-pastel-1" />
      <span className="min-w-0 flex-1">
        <span className="block font-semibold text-text">Delete account</span>
        <span className="block text-sm text-muted">Erase your account and all your data</span>
      </span>
      <button type="button" onClick={() => setOpen(true)} className={`${pill} bg-surface-2 text-danger`}>
        Delete
      </button>
      <dialog
        ref={ref}
        onClose={() => setOpen(false)}
        aria-labelledby="delete-title"
        className="sheet m-0 max-h-[92dvh] w-full max-w-none overflow-y-auto rounded-t-3xl border-0 bg-surface p-0 text-text inset-x-0 top-auto bottom-0 backdrop:bg-black/60 md:inset-0 md:m-auto md:h-fit md:max-w-md md:rounded-card"
      >
        {shown && <DeleteForm onClose={() => setOpen(false)} />}
      </dialog>
    </div>
  )
}

function DeleteForm({ onClose }: { onClose: () => void }) {
  const download = useDownloadBackup()
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function erase() {
    setBusy(true)
    setError('')
    try {
      const res = await fetch('/api/account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete' }),
      })
      if (!res.ok) throw new Error()
    } catch {
      setBusy(false)
      return setError('Could not reach Orby. Check your connection and try again.')
    }
    await authClient.signOut().catch(() => {})
    forgetThisDevice()
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- a full load drops the account's data from memory
    window.location.assign('/sign-in?deleted=1')
  }
  return (
    <div className="flex flex-col gap-5 p-6 pb-[calc(1.5rem_+_env(safe-area-inset-bottom))]">
      <div className="flex items-start justify-between gap-3">
        <h2 id="delete-title" className="text-xl font-semibold">
          Delete your account?
        </h2>
        <button type="button" onClick={onClose} className={`grid size-10 place-items-center rounded-full bg-surface-2 ${focusRing}`}>
          <X aria-hidden="true" className="size-5" />
          <span className="sr-only">Close</span>
        </button>
      </div>
      <ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm text-muted">
        <li>You are signed out on every device straight away.</li>
        <li>Your account and everything in it are erased for good after {DELETE_AFTER_DAYS} days. Sign in before then to keep it.</li>
        <li>Groww and your bank are not touched.</li>
      </ul>
      <button type="button" onClick={download} className={`${pill} justify-center bg-surface-2 text-text`}>
        <HardDriveDownload aria-hidden="true" className="size-4" />
        Download a backup first
      </button>
      <label className="flex flex-col gap-1.5 text-sm font-medium">
        Type DELETE to confirm
        <input
          value={typed}
          onChange={e => setTyped(e.target.value)}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          className={`rounded-2xl bg-surface-2 px-4 py-3 text-base ${focusRing}`}
        />
      </label>
      {error && (
        <p role="alert" className="text-sm font-medium text-danger">
          {error}
        </p>
      )}
      <button
        type="button"
        disabled={typed.trim().toUpperCase() !== 'DELETE' || busy}
        onClick={erase}
        className={`${pill} min-h-12 justify-center bg-danger text-white`}
      >
        <Trash2 aria-hidden="true" className="size-4" />
        {busy ? 'Deleting…' : 'Delete my account'}
      </button>
    </div>
  )
}
