'use client'

import Link from 'next/link'
import type { ReactNode } from 'react'
import { useOrby } from '@/lib/store'
import { moduleOn, type ModuleKey } from '@/lib/sample-data'

// A turned-off module keeps its data. Its route says so, rather than showing numbers that are not counted.
export function ModuleRoute({ module, title, children }: { module: ModuleKey; title: string; children: ReactNode }) {
  const { state } = useOrby()
  if (moduleOn(state.modules, module)) return children
  return (
    <div className="flex max-w-prose flex-col gap-4">
      <h1 className="text-2xl font-semibold text-text">{title}</h1>
      <p className="text-base text-muted">
        {title} is turned off. Turn it on in{' '}
        <Link
          href="/menu#modules"
          className="font-semibold text-text underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          Settings
        </Link>
        .
      </p>
    </div>
  )
}
