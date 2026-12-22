'use client'

import { useLayoutEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { Camera, LogOut, Pencil, Puzzle, Settings, Trophy, UserRound } from 'lucide-react'
import { Avatar, flyIn } from '@/components/avatar'
import { focusRing, Group, LinkRow, Tile } from '@/components/menu-screen'
import { PhotoCropSheet } from '@/components/photo-crop-sheet'
import { authClient } from '@/lib/auth-client'
import { photoProblem } from '@/lib/photo'
import { moduleOn } from '@/lib/sample-data'
import { forgetThisDevice } from '@/lib/saved-state'
import { useOrby } from '@/lib/store'

const NAME_MAX = 60

// Who you are in Orby: picture, name, points and signing out. How the app behaves is in Settings (menu-screen.tsx).
export function ProfileScreen() {
  const { state } = useOrby()
  return (
    <div className="flex flex-col gap-6">
      <h1 className="sr-only">Profile</h1>
      <ProfileHero />
      <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
        <Group id="play" title="Play">
          <LinkRow href="/leaderboard" Icon={Trophy} tone="bg-pastel-3" label="Leaderboard" detail="Points, streaks and badges" />
          {moduleOn(state.modules, 'trail') && (
            <LinkRow href="/play" Icon={Puzzle} tone="bg-pastel-2" label="Trail" detail="Today’s puzzle, 15 points a day" />
          )}
        </Group>
        <Group id="account" title="Account">
          <AccountRow />
          <LinkRow href="/menu" Icon={Settings} tone="bg-pastel-2" label="Settings" detail="Themes, language, app lock" />
        </Group>
      </div>
    </div>
  )
}

function AccountRow() {
  const { data } = authClient.useSession()
  const { saveNow } = useOrby()
  const [busy, setBusy] = useState(false)
  async function signOut() {
    setBusy(true)
    // The last change goes to the account before this device's copy is cleared.
    await saveNow()
    await authClient.signOut()
    // This device's copy belongs to the account; the next person to sign in here starts from their own.
    forgetThisDevice()
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- a full load drops the signed-out account's data from memory
    window.location.assign('/sign-in')
  }
  return (
    <div className="flex min-h-14 items-center gap-3 px-3 py-2.5">
      <Tile Icon={UserRound} tone="bg-pastel-4" />
      <span className="min-w-0 flex-1">
        <span className="block font-semibold text-text">Signed in</span>
        <span className="block truncate text-sm text-muted">{data?.user.email ?? '…'}</span>
      </span>
      <button
        type="button"
        disabled={busy}
        onClick={signOut}
        className={`inline-flex min-h-10 shrink-0 items-center gap-2 rounded-pill bg-surface-2 px-4 text-sm font-semibold text-text disabled:opacity-60 ${focusRing}`}
      >
        <LogOut aria-hidden="true" className="size-4" />
        {busy ? 'Signing out…' : 'Sign out'}
      </button>
    </div>
  )
}

function ProfileHero() {
  const { state, setName, setPhoto } = useOrby()
  const [editing, setEditing] = useState(false)
  const [name, setNameText] = useState(state.profile.name)
  const [nameError, setNameError] = useState<string | null>(null)
  const [msg, setMsg] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const [cropping, setCropping] = useState<Blob | string | null>(null) // a new file, or the current photo to re-adjust
  const openTasks = state.tasks.filter(t => !t.done).length

  function saveName(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const trimmed = name.trim()
    if (trimmed === '' || trimmed.length > NAME_MAX) return setNameError(`Enter a name between 1 and ${NAME_MAX} characters.`)
    setName(trimmed)
    setNameText(trimmed)
    setNameError(null)
    setEditing(false)
    setMsg({ tone: 'ok', text: 'Name saved.' })
  }

  function chooseFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = '' // so choosing the same file again still fires a change
    if (!file) return
    const problem = photoProblem(file)
    if (problem) return setMsg({ tone: 'error', text: problem })
    setMsg(null)
    setCropping(file)
  }

  function saveCrop(dataUrl: string) {
    setPhoto(dataUrl)
    setCropping(null)
    setMsg({ tone: 'ok', text: 'Picture updated.' })
  }

  // Grows out of the small picture that was tapped on Home, instead of the page just swapping.
  const heroRef = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (heroRef.current) flyIn(heroRef.current)
  }, [])

  const stats = [
    { label: 'Accounts', value: state.accounts.length },
    { label: 'Goals', value: state.goals.length },
    { label: 'Open tasks', value: openTasks },
  ]

  return (
    <section aria-labelledby="profile-heading" className="relative overflow-hidden rounded-card bg-surface">
      {/* The banner: two soft pastel blobs on the main pastel, behind the picture. */}
      <div aria-hidden="true" className="relative h-28 overflow-hidden bg-pastel-2 md:h-36">
        <div className="absolute -top-1/2 -right-[8%] h-[180%] w-1/2 rounded-full bg-pastel-1 opacity-80 blur-3xl" />
        <div className="absolute -bottom-3/4 left-[18%] h-[170%] w-1/2 rounded-full bg-pastel-3 opacity-70 blur-3xl" />
      </div>
      <div className="px-5 pb-5 md:px-6">
        <div className="-mt-16 flex items-end justify-between gap-3">
          <div className="relative">
            <div ref={heroRef} className="origin-top-left rounded-full p-1 ring-4 ring-surface">
              <Avatar size={128} />
            </div>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className={`absolute right-0 bottom-0 grid size-9 place-items-center rounded-full bg-text text-bg shadow-md ring-4 ring-surface transition-transform active:scale-90 disabled:opacity-60 ${focusRing}`}
            >
              <Camera aria-hidden="true" className="size-4" />
              <span className="sr-only">{state.profile.photo ? 'Change photo' : 'Add photo'}</span>
            </button>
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
          {state.profile.photo && (
            <span className="mb-1 flex gap-2">
              <button
                type="button"
                onClick={() => setCropping(state.profile.photo ?? null)}
                className={`min-h-9 rounded-pill bg-surface-2 px-4 text-sm font-semibold text-text ${focusRing}`}
              >
                Adjust
              </button>
              <button
                type="button"
                onClick={() => {
                  setPhoto(undefined)
                  setMsg({ tone: 'ok', text: 'Picture removed. Your initials show instead.' })
                }}
                className={`min-h-9 rounded-pill bg-surface-2 px-4 text-sm font-semibold text-text ${focusRing}`}
              >
                Remove
              </button>
            </span>
          )}
          <PhotoCropSheet source={cropping} onSave={saveCrop} onClose={() => setCropping(null)} />
        </div>

        {editing ? (
          <form noValidate onSubmit={saveName} className="mt-4 flex flex-col gap-2">
            <label htmlFor="profile-name" className="text-sm font-medium text-text">
              Your name
            </label>
            <div className="flex gap-2">
              <input
                id="profile-name"
                name="name"
                autoComplete="name"
                autoFocus
                value={name}
                maxLength={NAME_MAX}
                onChange={e => setNameText(e.target.value)}
                aria-invalid={nameError ? true : undefined}
                aria-describedby={nameError ? 'profile-name-error' : undefined}
                className={`min-w-0 flex-1 rounded-2xl bg-surface-2 px-4 py-3 text-base text-text ${focusRing}`}
              />
              <button type="submit" className={`min-h-11 rounded-pill bg-accent px-5 text-sm font-semibold text-on-accent ${focusRing}`}>
                Save
              </button>
            </div>
            {nameError && (
              <p id="profile-name-error" role="alert" className="text-sm text-danger">
                {nameError}
              </p>
            )}
          </form>
        ) : (
          <div className="mt-3 flex items-center gap-2">
            <h2 id="profile-heading" className="min-w-0 truncate text-2xl font-bold tracking-tight text-text">
              {state.profile.name}
            </h2>
            <button
              type="button"
              onClick={() => {
                setNameText(state.profile.name)
                setEditing(true)
                setMsg(null)
              }}
              className={`grid size-9 shrink-0 place-items-center rounded-full bg-surface-2 text-text ${focusRing}`}
            >
              <Pencil aria-hidden="true" className="size-4" />
              <span className="sr-only">Change your name</span>
            </button>
          </div>
        )}
        {msg && (
          <p
            role={msg.tone === 'error' ? 'alert' : 'status'}
            className={`mt-2 text-sm font-medium ${msg.tone === 'error' ? 'text-danger' : 'text-success'}`}
          >
            {msg.text}
          </p>
        )}

        <dl className="mt-5 grid grid-cols-3 gap-2">
          {stats.map(s => (
            <div key={s.label} className="flex flex-col-reverse rounded-2xl bg-surface-2 px-3 py-3 text-center">
              <dt className="text-xs text-muted">{s.label}</dt>
              <dd className="text-xl font-bold text-text tabular-nums">{s.value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  )
}
