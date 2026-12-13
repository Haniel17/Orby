'use client'

import { useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react'
import { Avatar } from '@/components/avatar'
import { ExportCsvButton } from '@/components/export-csv-button'
import { ScheduleEditor } from '@/components/schedule-editor'
import { photoProblem, pictureToDataUrl } from '@/lib/photo'
import { useOrby } from '@/lib/store'

const NAME_MAX = 60
const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent'

function Card({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-heading`} className="min-w-0 scroll-mt-6 rounded-card bg-surface p-5">
      <h2 id={`${id}-heading`} className="text-lg font-semibold text-text">
        {title}
      </h2>
      <div className="mt-4">{children}</div>
    </section>
  )
}

export function MenuScreen() {
  return (
    <div className="flex flex-col gap-4 md:gap-6">
      <h1 className="text-3xl font-bold tracking-tight text-text">Settings</h1>
      <div className="grid gap-4 md:gap-6 lg:grid-cols-2 lg:items-start">
        <div className="flex min-w-0 flex-col gap-4 md:gap-6">
          <ProfileCard />
          <Card id="data" title="Your data">
            <p className="text-sm text-muted">
              Download every transaction as a spreadsheet file. It opens in Excel, Numbers or Google Sheets.
            </p>
            <ExportCsvButton className="mt-4" />
          </Card>
        </div>
        <div className="flex min-w-0 flex-col gap-4 md:gap-6">
          <Card id="work-schedule" title="Work schedule">
            <ScheduleEditor />
          </Card>
          <Card id="modules" title="Modules">
            <ModuleSwitches />
          </Card>
          <Card id="notifications" title="Notifications">
            <p className="text-sm text-muted">Email reminders arrive with the backend.</p>
          </Card>
        </div>
      </div>
    </div>
  )
}

function ProfileCard() {
  const { state, setName, setPhoto } = useOrby()
  const [name, setNameText] = useState(state.profile.name)
  const [nameError, setNameError] = useState<string | null>(null)
  const [nameSaved, setNameSaved] = useState(false)
  const [photoMsg, setPhotoMsg] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  function saveName(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const trimmed = name.trim()
    if (trimmed === '' || trimmed.length > NAME_MAX) {
      setNameError(`Enter a name between 1 and ${NAME_MAX} characters.`)
      setNameSaved(false)
      return
    }
    setName(trimmed)
    setNameText(trimmed)
    setNameError(null)
    setNameSaved(true)
  }

  async function chooseFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = '' // so choosing the same file again still fires a change
    if (!file) return
    const problem = photoProblem(file)
    if (problem) {
      setPhotoMsg({ tone: 'error', text: problem })
      return
    }
    setBusy(true)
    setPhotoMsg(null)
    try {
      setPhoto(await pictureToDataUrl(file))
      setPhotoMsg({ tone: 'ok', text: 'Picture updated.' })
    } catch {
      setPhotoMsg({ tone: 'error', text: 'That file could not be read as a picture. Try a different one.' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card id="profile" title="Profile">
      <div className="flex flex-col gap-5">
        <div className="flex flex-wrap items-center gap-4">
          <Avatar size={88} />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => fileRef.current?.click()}
              className={`min-h-11 rounded-pill bg-accent px-5 text-sm font-semibold text-on-accent disabled:opacity-60 ${focusRing}`}
            >
              {busy ? 'Preparing picture…' : state.profile.photo ? 'Change photo' : 'Add photo'}
            </button>
            {state.profile.photo && (
              <button
                type="button"
                onClick={() => {
                  setPhoto(undefined)
                  setPhotoMsg({ tone: 'ok', text: 'Picture removed. Your initials show instead.' })
                }}
                className={`min-h-11 rounded-pill bg-surface-2 px-5 text-sm font-semibold text-text ${focusRing}`}
              >
                Remove photo
              </button>
            )}
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={chooseFile}
              className="hidden"
              tabIndex={-1}
              aria-hidden="true"
            />
          </div>
        </div>
        <p className="text-sm text-muted">JPEG, PNG or WebP up to 2 MB. It stays on this device.</p>
        {photoMsg && (
          <p
            role={photoMsg.tone === 'error' ? 'alert' : 'status'}
            className={`text-sm ${photoMsg.tone === 'error' ? 'text-danger' : 'text-success'}`}
          >
            {photoMsg.text}
          </p>
        )}

        <form noValidate onSubmit={saveName} className="flex flex-col gap-2">
          <label htmlFor="profile-name" className="text-sm font-medium">
            Name
          </label>
          <div className="flex flex-col gap-3 sm:flex-row">
            <input
              id="profile-name"
              name="name"
              autoComplete="name"
              value={name}
              onChange={e => {
                setNameText(e.target.value)
                setNameSaved(false)
              }}
              aria-invalid={nameError ? true : undefined}
              aria-describedby={nameError ? 'profile-name-error' : undefined}
              className="min-w-0 flex-1 rounded-2xl bg-surface-2 px-4 py-3 text-base text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            />
            <button type="submit" className={`min-h-11 rounded-pill bg-surface-2 px-5 text-sm font-semibold text-text ${focusRing}`}>
              Save name
            </button>
          </div>
          {nameError && (
            <p id="profile-name-error" className="text-sm text-danger">
              {nameError}
            </p>
          )}
          {nameSaved && (
            <p role="status" className="text-sm text-success">
              Name saved.
            </p>
          )}
        </form>
      </div>
    </Card>
  )
}

function ModuleSwitches() {
  const { state, setModule } = useOrby()
  const rows = [
    { key: 'debts' as const, label: 'Debts', hint: 'Counts debts in net worth, safe to spend and Coming up.' },
    {
      key: 'investments' as const,
      label: 'Investments',
      hint: 'Shows the Invest tab, and counts holdings and fixed deposits in net worth.',
    },
  ]
  return (
    <div className="flex flex-col divide-y divide-border">
      {rows.map(r => {
        const on = state.modules[r.key]
        return (
          <div key={r.key} className="flex items-center justify-between gap-4 py-3">
            <div className="min-w-0">
              <p id={`module-${r.key}`} className="font-medium text-text">
                {r.label}
              </p>
              <p className="text-sm text-muted">{r.hint}</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={on}
              aria-labelledby={`module-${r.key}`}
              onClick={() => setModule(r.key, !on)}
              className={`relative h-7 w-12 shrink-0 rounded-pill transition-colors ${on ? 'bg-accent' : 'bg-surface-2'} ${focusRing}`}
            >
              <span
                aria-hidden="true"
                className={`absolute top-0.5 size-6 rounded-full transition-all ${on ? 'left-[1.4rem] bg-on-accent' : 'left-0.5 bg-muted'}`}
              />
            </button>
          </div>
        )
      })}
      <p className="pt-3 text-xs text-muted">Turning a module off keeps its data.</p>
    </div>
  )
}
