import { Landmark, Wallet } from 'lucide-react'
import { bankByCode } from '@/lib/banks'

// The bank's mark on a white tile, so it reads the same on any card colour and in dark mode. Banks without a logo
// show their initials; cash shows a wallet, and an unknown bank a plain bank icon. Decorative: the bank's name is always written next to it.
export function BankBadge({ bank, kind, className = 'size-9' }: { bank?: string; kind: 'bank' | 'cash'; className?: string }) {
  const b = bankByCode(bank)
  const tile = `grid shrink-0 place-items-center overflow-hidden rounded-xl bg-white text-[#141414] shadow-[0_1px_2px_rgb(0_0_0/0.12)] ${className}`
  if (kind === 'cash' || !b) {
    const Icon = kind === 'cash' ? Wallet : Landmark
    return (
      <span aria-hidden="true" className={tile}>
        <Icon className="size-1/2" />
      </span>
    )
  }
  if (b.logo)
    return (
      <span aria-hidden="true" className={tile}>
        {/* A static local SVG loaded as an image, so nothing inside it can run. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/banks/${b.code}.svg`} alt="" className="size-[72%] object-contain" />
      </span>
    )
  const initials = b.name
    .split(/\s+/)
    .filter(w => /^[A-Za-z]/.test(w) && !['of', 'and', 'the'].includes(w.toLowerCase()))
    .slice(0, 2)
    .map(w => w[0].toUpperCase())
    .join('')
  return (
    <span aria-hidden="true" className={`${tile} text-xs font-bold`}>
      {initials}
    </span>
  )
}

// A card-sized bank name: drops a trailing "Limited" or "Ltd".
export const shortBankName = (name: string) => name.replace(/\s+(Limited|Ltd\.?)$/i, '').trim()
