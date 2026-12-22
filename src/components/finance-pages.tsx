'use client'

import { useState, type ReactNode } from 'react'
import { AnalyticsCard, CommitmentsCard, DebtsCard, MyCards } from '@/components/finance-screen'
import { CashFlowCard, SpendingCard } from '@/components/home-dashboard'
import { RepeatSuggestions, SubscriptionList, SubscriptionReminders } from '@/components/subscriptions'
import { BankBadge, shortBankName } from '@/components/bank-badge'
import { Balance } from '@/components/account-carousel'
import { Amount } from '@/components/money'
import { bankByCode } from '@/lib/banks'
import { accountBalance, localToday, periodStart } from '@/lib/money'
import { useOrby } from '@/lib/store'
import type { FixedCommitment } from '@/lib/types'

// The heading every Finance sub-page opens with, with an optional figure on the right.
export function PageTitle({ title, sub, figure }: { title: string; sub: string; figure?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div className="min-w-0">
        <h1 className="text-3xl font-semibold tracking-tight text-text md:text-4xl">{title}</h1>
        <p className="mt-1 text-sm text-muted">{sub}</p>
      </div>
      {figure}
    </div>
  )
}

function Figure({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="sm:text-right">
      <p className="text-xs font-medium text-muted">{label}</p>
      <p className="text-2xl font-bold tracking-tight whitespace-nowrap text-text tabular-nums">{children}</p>
    </div>
  )
}

export function AnalyticsScreen() {
  const today = localToday()
  return (
    <>
      <PageTitle title="Analytics" sub="How this pay period compares, where the money went, and the last six months." />
      <div className="grid gap-4 md:gap-6 lg:grid-cols-2 lg:items-start">
        <AnalyticsCard />
        <div className="flex min-w-0 flex-col gap-4 md:gap-6">
          <CashFlowCard today={today} />
          <SpendingCard today={today} />
        </div>
      </div>
    </>
  )
}

export function AccountsScreen() {
  const { state } = useOrby()
  const [selectedId, setSelectedId] = useState(() => state.accounts[0]?.id ?? '')
  const [hidden, setHidden] = useState(true) // balances start hidden each time the page opens; the eye in My cards shows them
  const from = new Date(periodStart(localToday(), state.payday)).toISOString().slice(0, 10)
  // Money in and out of each account since payday. Transfers between own accounts count for both sides.
  const flow = (id: string) => {
    let moneyIn = 0
    let moneyOut = 0
    for (const t of state.txns) {
      if (t.date < from) continue
      if (t.accountId === id) {
        if (t.type === 'income') moneyIn += t.amount
        else moneyOut += t.amount
      } else if (t.toAccountId === id) moneyIn += t.amount
    }
    return { moneyIn, moneyOut }
  }

  return (
    <>
      <PageTitle title="Accounts" sub="Each account's balance, and what came in and went out since payday." />
      <div className="grid gap-6 lg:grid-cols-2 lg:items-start lg:gap-8">
        <MyCards selectedId={selectedId} onSelect={setSelectedId} hidden={hidden} setHidden={setHidden} />
        <section aria-labelledby="account-list-heading" className="min-w-0 rounded-card bg-surface p-5 md:p-6">
          <h2 id="account-list-heading" className="text-lg font-semibold text-text">
            All accounts
          </h2>
          <ul className="mt-2 flex flex-col divide-y divide-border">
            {state.accounts.map(a => {
              const { moneyIn, moneyOut } = flow(a.id)
              const active = a.id === selectedId
              return (
                <li key={a.id}>
                  <button
                    type="button"
                    aria-pressed={active}
                    onClick={() => setSelectedId(a.id)}
                    className={`-mx-3 flex w-[calc(100%+1.5rem)] min-w-0 items-center gap-3 rounded-2xl px-3 py-3.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-accent ${
                      active ? 'bg-surface-2' : 'hover:bg-surface-2/60'
                    }`}
                  >
                    <BankBadge bank={a.bank} kind={a.kind} className="size-10" />
                    <div className="min-w-0 flex-1">
                      <p translate="no" className="truncate text-sm font-semibold text-text">
                        {a.nickname}
                      </p>
                      <p className="text-xs text-muted">
                        {a.kind === 'cash'
                          ? 'Cash'
                          : `${shortBankName(bankByCode(a.bank)?.name ?? 'Bank')}${a.last4 ? ` · •••• ${a.last4}` : ''}`}{' '}
                        · in <Amount paise={moneyIn} /> · out <Amount paise={moneyOut} />
                      </p>
                    </div>
                    <Balance
                      paise={accountBalance(a, state.txns)}
                      hidden={hidden}
                      className="shrink-0 font-semibold whitespace-nowrap text-text"
                    />
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      </div>
    </>
  )
}

function monthlyTotal(commitments: FixedCommitment[], groups: FixedCommitment['group'][]): number {
  return commitments.filter(c => groups.includes(c.group)).reduce((s, c) => s + c.amount, 0)
}

export function BillsScreen() {
  const { state } = useOrby()
  return (
    <>
      <PageTitle
        title="Bills"
        sub="Rent and travel for this pay period. Confirm each with one tap, or pay from another account this month."
        figure={
          <Figure label="Each month">
            <Amount paise={monthlyTotal(state.commitments, ['rent', 'travel'])} />
          </Figure>
        }
      />
      <div className="max-w-3xl">
        <CommitmentsCard id="bills" title="This pay period" groups={['rent', 'travel']} />
      </div>
    </>
  )
}

export function SubscriptionsScreen() {
  const { state } = useOrby()
  const monthly = monthlyTotal(state.commitments, ['subscriptions'])
  return (
    <>
      <PageTitle
        title="Subscriptions"
        sub="Everything that renews every month, when it bills, and a reminder before it does."
        figure={
          <div className="flex gap-8">
            <Figure label="Each month">
              <Amount paise={monthly} />
            </Figure>
            <Figure label="A year">
              <Amount paise={monthly * 12} />
            </Figure>
          </div>
        }
      />
      <div className="grid gap-4 md:gap-6 lg:grid-cols-2 lg:items-start">
        <div className="flex min-w-0 flex-col gap-4">
          <SubscriptionReminders link={false} />
          <RepeatSuggestions />
          <SubscriptionList />
        </div>
        <CommitmentsCard id="subscriptions" title="Mark paid this pay period" groups={['subscriptions']} />
      </div>
    </>
  )
}

export function DebtsScreen() {
  const { state } = useOrby()
  const owed = state.debts.reduce((s, d) => s + d.owed, 0)
  const monthly = state.debts.filter(d => d.owed > 0).reduce((s, d) => s + Math.min(d.monthlyDue, d.owed), 0)
  return (
    <>
      <PageTitle
        title="Debts"
        sub="Loans, cards and EMIs. Marking a payment lowers what is owed."
        figure={
          <div className="flex gap-8">
            <Figure label="Owed">
              <Amount paise={owed} />
            </Figure>
            <Figure label="Due each month">
              <Amount paise={monthly} />
            </Figure>
          </div>
        }
      />
      <div className="max-w-3xl">
        <DebtsCard />
      </div>
    </>
  )
}
