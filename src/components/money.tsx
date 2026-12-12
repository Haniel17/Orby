import { formatINR, formatUSD } from '@/lib/money'

type AmountProps = { className?: string } & (
  | { paise: number; cents?: never }
  | { cents: number; paise?: never }
)

// Exactly one of paise (INR) or cents (USD). Tabular figures keep columns aligned.
export function Amount(props: AmountProps) {
  const text = props.paise !== undefined ? formatINR(props.paise) : formatUSD(props.cents)
  return <span className={props.className ? `tabular-nums ${props.className}` : 'tabular-nums'}>{text}</span>
}
