'use client'

import Link from 'next/link'
import { ArrowUpRight, ChevronRight, Settings, Trophy, type LucideIcon } from 'lucide-react'
import { Avatar } from '@/components/avatar'
import { DETAIL, FINANCE_SECTIONS } from '@/components/finance-tabs'
import { focusRing, LinkRow, MODULES } from '@/components/menu-screen'
import { weighDetail, wishDetail } from '@/components/nav'
import { moduleOn, type ModuleKey } from '@/lib/sample-data'
import { useOrby } from '@/lib/store'

const TONES = ['bg-pastel-1', 'bg-pastel-2', 'bg-pastel-3', 'bg-pastel-4']
const PAGES: Partial<Record<ModuleKey, string>> = {
  orbit: '/orbit',
  tasks: '/tasks',
  fitness: '/fitness',
  wishlist: '/wishlist',
  trail: '/play',
}
const lift =
  'transition-[translate,box-shadow] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:shadow-[0_14px_30px_-18px_rgb(0_0_0/0.45)] active:scale-[0.98]'

// Where the side rail's Menu button leads: every page that is not one of its main tabs. Modules turned off drop out.
export function ModulesScreen() {
  const { state } = useOrby()
  const open = state.tasks.filter(t => !t.done).length
  // One live line each, where there is something to say; otherwise what the module is for.
  const live: Partial<Record<ModuleKey, string>> = {
    tasks: open ? `${open} to do` : 'All done',
    fitness: weighDetail(state.weights),
    wishlist: wishDetail(state.wishlist),
  }
  const tiles: { href: string; label: string; detail: string; Icon: LucideIcon }[] = [
    ...(Object.keys(PAGES) as ModuleKey[])
      .filter(k => moduleOn(state.modules, k))
      .map(k => {
        const { label, hint, Icon } = MODULES.find(m => m.key === k)!
        return { href: PAGES[k]!, label, detail: live[k] ?? hint, Icon }
      }),
    { href: '/leaderboard', label: 'Leaderboard', detail: 'Points, streaks and badges', Icon: Trophy },
  ]
  const finance = FINANCE_SECTIONS.filter(s => DETAIL[s.href] && (s.module === undefined || moduleOn(state.modules, s.module)))

  return (
    <div className="dash-in flex min-w-0 flex-col gap-6 md:gap-8">
      <h1 className="text-3xl font-semibold tracking-tight text-text md:text-4xl">Menu</h1>

      <ul aria-label="Modules" className="grid grid-cols-2 gap-2.5 md:gap-4 lg:grid-cols-3">
        {tiles.map(({ href, label, detail, Icon }, i) => (
          <li key={href} className="min-w-0">
            <Link
              href={href}
              className={`group relative isolate flex h-full min-h-40 min-w-0 flex-col justify-between gap-6 overflow-hidden rounded-card p-4 text-on-pastel md:min-h-48 md:p-6 ${TONES[i % TONES.length]} ${lift} ${focusRing}`}
            >
              <Icon
                aria-hidden="true"
                strokeWidth={1.25}
                className="absolute -right-5 -bottom-6 -z-10 size-24 opacity-10 transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:-translate-x-1 group-hover:-translate-y-1 group-hover:-rotate-6 motion-reduce:transition-none md:size-28 xl:size-40"
              />
              <span className="flex items-start justify-between">
                <span className="grid size-11 place-items-center rounded-2xl bg-on-pastel/10 md:size-12">
                  <Icon aria-hidden="true" className="size-5 md:size-6" />
                </span>
                <ArrowUpRight aria-hidden="true" className="size-5 opacity-50 transition-opacity group-hover:opacity-100" />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-lg font-semibold tracking-tight md:text-2xl">{label}</span>
                <span className="mt-0.5 block text-sm text-pretty opacity-75">{detail}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>

      <section aria-labelledby="menu-finance">
        <h2 id="menu-finance" className="mb-3 text-lg font-semibold text-text">
          Finance
        </h2>
        <ul className="flex flex-wrap gap-2">
          {finance.map(({ href, label }) => {
            const { Icon } = DETAIL[href]
            return (
              <li key={href}>
                <Link
                  href={href}
                  className={`flex min-h-11 items-center gap-2 rounded-pill bg-surface px-3.5 text-sm font-semibold text-text transition-colors hover:bg-surface-2 active:bg-surface-2 ${focusRing}`}
                >
                  <Icon aria-hidden="true" className="size-4 text-muted" />
                  <span>{label}</span>
                </Link>
              </li>
            )
          })}
        </ul>
      </section>

      <div className="grid gap-2.5 md:grid-cols-2 md:gap-4">
        <Link
          href="/profile"
          className={`flex min-w-0 items-center gap-3 rounded-card bg-surface px-5 py-4 transition-colors hover:bg-surface-2 ${focusRing}`}
        >
          <Avatar size={40} />
          <span className="min-w-0 flex-1">
            <span className="block truncate font-semibold text-text">{state.profile.name || 'Your profile'}</span>
            <span className="block truncate text-sm text-muted">Picture, name, sign out</span>
          </span>
          <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted" />
        </Link>
        <div className="rounded-card bg-surface p-2">
          <LinkRow href="/menu" Icon={Settings} tone="bg-pastel-2" label="Settings" detail="Themes, modules, app lock" />
        </div>
      </div>
    </div>
  )
}
