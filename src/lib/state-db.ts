import { createHash } from 'node:crypto'
import { db } from '@/lib/auth'

// Server only. A person's state is kept in three tables: orby_state holds all but two things, orby_txn has a row for
// each transaction and orby_photo one for each picture (the state holds the picture's hash in its place).
// An account saved before those tables existed has everything inside orby_state, and so does one last saved by an older
// release. A state with `txns` in it is therefore always whole, and moves over on its next save.
type Obj = Record<string, unknown>
type State = Obj & { txns?: Obj[]; profile: Obj; orbit?: Obj }
interface Row {
  state: State
  txns: Obj[] | null
  photos?: Record<string, string> | null
}

export const TXNS = `(select jsonb_agg(t."txn" order by t."n") from "orby_txn" t where t."userId" = s."userId") as "txns"`
const PHOTOS = `(select jsonb_object_agg(p."id", p."data") from "orby_photo" p where p."userId" = s."userId") as "photos"`

// Every picture passed through `change`; one that comes back empty is left out.
function withPhotos(state: State, change: (picture: string) => string | undefined): State {
  const { photo, ...profile } = state.profile
  const mine = typeof photo === 'string' ? change(photo) : undefined
  const pics = (state.orbit?.pics as { src: string }[] | undefined)?.flatMap(p => {
    const src = change(p.src)
    return src ? [{ ...p, src }] : []
  })
  return { ...state, profile: mine ? { ...profile, photo: mine } : profile, ...(pics ? { orbit: { ...state.orbit, pics } } : {}) }
}

// The state as the app knows it. Without `photos` in the row (reminders have no use for them) it has no pictures.
export const wholeState = ({ state, txns, photos }: Row): State =>
  withPhotos({ ...state, txns: state.txns ?? txns ?? [] }, p => (p.startsWith('data:') ? p : photos?.[p]))

export async function loadSaved(userId: string) {
  const { rows } = await db.query(
    `select s."state", s."revision", s."saveId", ${TXNS}, ${PHOTOS} from "orby_state" s where s."userId" = $1`,
    [userId],
  )
  if (!rows[0]) return null
  const row = rows[0] as Row & { revision: string; saveId: string | null }
  return { state: wholeState(row), revision: Number(row.revision), saveId: row.saveId, photos: Object.keys(row.photos ?? {}) }
}

// Saves a checked state on top of revision `base` (0: the first save), all or nothing in one statement. False when the
// account has moved on since. `held` lists the pictures already kept, which are not sent to the database again.
export async function writeState(userId: string, state: unknown, base: number, saveId: string | null, held: string[]): Promise<boolean> {
  const photos = new Map<string, string>()
  const { txns, ...rest } = withPhotos(state as State, picture => {
    const id = createHash('sha256').update(picture).digest('hex')
    photos.set(id, picture)
    return id
  })
  const fresh = [...photos].filter(([id]) => !held.includes(id))
  // shortcut: removing a transaction rewrites the rows after it, as each is kept by its place in the list; fine for
  // thousands, key them by id if someone reaches tens of thousands.
  const { rows } = await db.query(
    `with "saved" as (${
      base === 0
        ? `insert into "orby_state" ("userId", "state", "revision", "saveId") select $1, $2, $3::bigint + 1, $4
           on conflict ("userId") do nothing returning "userId"`
        : `update "orby_state" set "state" = $2, "revision" = "revision" + 1, "saveId" = $4, "updatedAt" = now()
           where "userId" = $1 and "revision" = $3 returning "userId"`
    }),
     "put" as (
       insert into "orby_txn" ("userId", "n", "txn")
       select s."userId", t."n", t."txn" from "saved" s, jsonb_array_elements($5::jsonb) with ordinality as t("txn", "n")
       on conflict ("userId", "n") do update set "txn" = excluded."txn" where "orby_txn"."txn" is distinct from excluded."txn"),
     "cut" as (
       delete from "orby_txn" t using "saved" s where t."userId" = s."userId" and t."n" > jsonb_array_length($5::jsonb)),
     "added" as (
       insert into "orby_photo" ("userId", "id", "data")
       select s."userId", p."id", p."data" from "saved" s, unnest($6::text[], $7::text[]) as p("id", "data") on conflict do nothing),
     "removed" as (
       delete from "orby_photo" p using "saved" s where p."userId" = s."userId" and p."id" <> all($8::text[]))
     select 1 from "saved"`,
    [
      userId,
      JSON.stringify(rest),
      base,
      saveId,
      JSON.stringify(txns),
      fresh.map(([id]) => id),
      fresh.map(([, data]) => data),
      [...photos.keys()],
    ],
  )
  return rows.length > 0
}
