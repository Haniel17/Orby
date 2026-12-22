'use client'

import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { Check, ChevronDown } from 'lucide-react'

export type SelectOption = { value: string; label: string }

// Accounts as picker options: nickname and the last four digits only, never a full number.
export const accountOptions = (accounts: { id: string; nickname: string; last4?: string }[]): SelectOption[] =>
  accounts.map(a => ({ value: a.id, label: `${a.nickname}${a.last4 ? ` (•••• ${a.last4})` : ''}` }))

// Orby's own drop-down, in place of the browser's grey menu (the iPhone wheel). The list is a popover, so it sits
// above sheets and is never clipped by them; it opens below the field, or above when there is no room, and grows in
// (globals.css, .select-list). Arrow keys, Home and End move through it; Enter picks; Escape or a tap outside closes it.
export function Select({
  id,
  value,
  options,
  onChange,
  placeholder = 'Choose…',
  className = '',
  invalid,
  describedBy,
  label,
}: {
  id?: string
  value: string
  options: SelectOption[]
  onChange(value: string): void
  placeholder?: string
  className?: string // the field's look, as for the form's text fields
  invalid?: boolean
  describedBy?: string
  label?: string // its name for screen readers, where no visible label is tied to it
}) {
  const listId = useId()
  const ownId = useId()
  const buttonId = id ?? ownId
  const button = useRef<HTMLButtonElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const current = options.find(o => o.value === value)

  useEffect(() => {
    const l = list.current
    const b = button.current
    if (!l || !b) return
    // Placed just before it shows, from where the field is now.
    const onBefore = (e: Event) => {
      if ((e as ToggleEvent).newState !== 'open') return
      const r = b.getBoundingClientRect()
      const below = window.innerHeight - r.bottom
      const up = below < 260 && r.top > below
      // At least as wide as the field, and wider for long names, growing towards the side with more room.
      const right = r.left + r.right > window.innerWidth
      l.style.left = right ? 'auto' : `${r.left}px`
      l.style.right = right ? `${document.documentElement.clientWidth - r.right}px` : 'auto'
      l.style.minWidth = `${r.width}px`
      l.style.maxWidth = `${Math.max(r.width, Math.min(384, (right ? r.right : window.innerWidth - r.left) - 16))}px`
      l.style.maxHeight = `${Math.max(160, Math.min(320, (up ? r.top : below) - 16))}px`
      l.style.top = up ? 'auto' : `${r.bottom + 6}px`
      l.style.bottom = up ? `${window.innerHeight - r.top + 6}px` : 'auto'
      l.toggleAttribute('data-up', up)
    }
    const onToggle = (e: Event) => {
      const isOpen = (e as ToggleEvent).newState === 'open'
      setOpen(isOpen)
      if (isOpen) (l.querySelector<HTMLElement>('[aria-selected="true"]') ?? l.querySelector<HTMLElement>('[role="option"]'))?.focus()
    }
    // The list is placed once, so it closes if the page or sheet scrolls under it, or the window changes size.
    const onScroll = (e: Event) => {
      if (!l.contains(e.target as Node) && l.matches(':popover-open')) l.hidePopover()
    }
    const onResize = () => l.matches(':popover-open') && l.hidePopover()
    l.addEventListener('beforetoggle', onBefore)
    l.addEventListener('toggle', onToggle)
    window.addEventListener('scroll', onScroll, true)
    window.addEventListener('resize', onResize)
    return () => {
      l.removeEventListener('beforetoggle', onBefore)
      l.removeEventListener('toggle', onToggle)
      window.removeEventListener('scroll', onScroll, true)
      window.removeEventListener('resize', onResize)
    }
  }, [])

  const pick = (v: string) => {
    onChange(v)
    list.current?.hidePopover()
    button.current?.focus()
  }

  const onListKey = (e: KeyboardEvent) => {
    const items = [...(list.current?.querySelectorAll<HTMLElement>('[role="option"]') ?? [])]
    const at = items.indexOf(document.activeElement as HTMLElement)
    const go = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: items.length - 1 }[e.key]
    if (go === undefined) return
    e.preventDefault()
    items[Math.max(0, Math.min(items.length - 1, go))]?.focus()
  }

  return (
    <>
      <button
        ref={button}
        id={buttonId}
        type="button"
        role="combobox"
        aria-label={label}
        popoverTarget={listId}
        aria-haspopup="listbox"
        aria-controls={listId}
        aria-expanded={open}
        aria-describedby={describedBy}
        onKeyDown={e => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault()
            list.current?.showPopover()
          }
        }}
        className={`flex items-center justify-between gap-2 text-left ${invalid ? 'outline-2 outline-danger' : ''} ${className}`}
      >
        <span className={`truncate ${current ? '' : 'text-muted'}`}>{current?.label ?? placeholder}</span>
        <ChevronDown
          aria-hidden="true"
          className={`size-4 shrink-0 text-muted transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${open ? 'rotate-180' : ''}`}
        />
      </button>
      <div
        ref={list}
        id={listId}
        popover="auto"
        role="listbox"
        aria-labelledby={buttonId}
        onKeyDown={onListKey}
        onBlur={e => {
          // Tabbing away closes it, like a native menu.
          if (!list.current?.contains(e.relatedTarget as Node) && e.relatedTarget !== button.current) list.current?.hidePopover()
        }}
        className="select-list fixed m-0 overflow-y-auto overscroll-contain rounded-2xl border border-border bg-surface p-1.5 text-text shadow-[0_18px_40px_-16px_rgb(0_0_0/0.35)]"
      >
        {options.map(o => {
          const selected = o.value === value
          return (
            <button
              key={o.value}
              type="button"
              role="option"
              aria-selected={selected}
              tabIndex={-1}
              onClick={() => pick(o.value)}
              className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left text-base transition-colors hover:bg-surface-2 focus-visible:bg-surface-2 focus-visible:outline-none ${selected ? 'font-semibold' : ''}`}
            >
              <span className="truncate">{o.label}</span>
              {selected && <Check aria-hidden="true" className="size-4 shrink-0" />}
            </button>
          )
        })}
      </div>
    </>
  )
}
