import { useMemo, useState } from 'react'
import { ArrowDownLeft, ArrowUpRight, ExternalLink, Gauge, UserCog, XCircle } from 'lucide-react'
import type { ReactNode } from 'react'
import type { ActivityItem } from '@/hooks/useHistory'
import type { FailedAttempt } from '@/lib/failed'
import { Card, Pill } from '@/components/ui'
import { CHAIN_ID, cn, money, shortAddress } from '@/lib/tillguard'
import { buildTxExplorerUrl } from '@/onchain-facts'

type Row = {
  id: string
  timestamp: number
  icon: ReactNode
  title: string
  detail?: string
  amount?: bigint
  sign?: '-' | '+'
  status: 'success' | 'failed' | 'info'
  txHash?: string
  payment: boolean
  localOnly?: boolean
}

function dayLabel(ts: number): string {
  const d = new Date(ts * 1000)
  const today = new Date()
  const yesterday = new Date()
  yesterday.setDate(today.getDate() - 1)
  const same = (a: Date, b: Date) => a.toDateString() === b.toDateString()
  if (same(d, today)) return 'Today'
  if (same(d, yesterday)) return 'Yesterday'
  return d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
}

const time = (ts: number) => new Date(ts * 1000).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })

function toRows(items: ActivityItem[], failed: FailedAttempt[], me: string | undefined): Row[] {
  const rows: Row[] = []
  const who = (a: string) => (me && a.toLowerCase() === me.toLowerCase() ? 'you' : shortAddress(a))
  for (const i of items) {
    const base = { id: i.id, timestamp: i.timestamp, txHash: i.txHash }
    if (i.kind === 'spent') {
      rows.push({
        ...base,
        icon: <ArrowUpRight className="h-4 w-4" aria-hidden />,
        title: `To ${shortAddress(i.to)}`,
        detail: [i.memo, `sent by ${who(i.spender)}`].filter(Boolean).join(' · '),
        amount: i.amount,
        sign: '-',
        status: 'success',
        payment: true,
      })
    } else if (i.kind === 'deposit') {
      rows.push({
        ...base,
        icon: <ArrowDownLeft className="h-4 w-4" aria-hidden />,
        title: 'Funds added',
        detail: `from ${who(i.from)}`,
        amount: i.amount,
        sign: '+',
        status: 'success',
        payment: false,
      })
    } else if (i.kind === 'limit') {
      rows.push({
        ...base,
        icon: <Gauge className="h-4 w-4" aria-hidden />,
        title: i.oldLimit === 0n ? 'Daily limit set' : 'Daily limit changed',
        detail: i.oldLimit === 0n ? `${money(i.newLimit)} USDC per day` : `${money(i.oldLimit)} to ${money(i.newLimit)} USDC per day`,
        status: 'info',
        payment: false,
      })
    } else {
      rows.push({
        ...base,
        icon: <UserCog className="h-4 w-4" aria-hidden />,
        title: i.allowed ? 'Staff added' : 'Staff removed',
        detail: shortAddress(i.operator),
        status: 'info',
        payment: false,
      })
    }
  }
  for (const f of failed) {
    rows.push({
      id: f.id,
      timestamp: f.timestamp,
      icon: <XCircle className="h-4 w-4" aria-hidden />,
      title: `To ${shortAddress(f.to)}`,
      detail: f.reason,
      amount: BigInt(f.amount),
      sign: '-',
      status: 'failed',
      txHash: f.txHash,
      payment: true,
      localOnly: !f.txHash,
    })
  }
  return rows.sort((a, b) => b.timestamp - a.timestamp)
}

export function HistoryCard({
  items,
  failed,
  me,
  loading,
  error,
}: {
  items: ActivityItem[]
  failed: FailedAttempt[]
  me: string | undefined
  loading: boolean
  error: boolean
}) {
  const [tab, setTab] = useState<'payments' | 'all'>('payments')
  const [limit, setLimit] = useState(25)

  const rows = useMemo(() => toRows(items, failed, me), [items, failed, me])
  const visible = (tab === 'payments' ? rows.filter((r) => r.payment) : rows).slice(0, limit)
  const total = tab === 'payments' ? rows.filter((r) => r.payment).length : rows.length

  const groups: { label: string; rows: Row[]; spent: bigint }[] = []
  for (const r of visible) {
    const label = dayLabel(r.timestamp)
    let g = groups.find((x) => x.label === label)
    if (!g) {
      g = { label, rows: [], spent: 0n }
      groups.push(g)
    }
    g.rows.push(r)
    if (r.payment && r.status === 'success' && r.amount) g.spent += r.amount
  }

  return (
    <Card
      title="Transaction history"
      subtitle="Every day is kept. Nothing here is cleared by the daily reset."
      action={
        <div className="flex rounded-full bg-white/[0.05] p-1 text-xs font-medium" role="tablist">
          {(['payments', 'all'] as const).map((t) => (
            <button
              key={t}
              role="tab"
              aria-selected={tab === t}
              onClick={() => setTab(t)}
              className={cn('rounded-full px-3 py-1.5 transition', tab === t ? 'bg-ember-500 text-char-950' : 'text-zinc-400 hover:text-zinc-200')}
            >
              {t === 'payments' ? 'Payments' : 'All activity'}
            </button>
          ))}
        </div>
      }
    >
      {loading && rows.length === 0 ? (
        <div className="space-y-3" aria-busy>
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-14 animate-shimmer rounded-2xl bg-white/[0.04]" />
          ))}
        </div>
      ) : error && rows.length === 0 ? (
        <p className="py-8 text-center text-sm text-red-300">Could not load history from Arc Testnet. It will retry automatically.</p>
      ) : groups.length === 0 ? (
        <p className="py-10 text-center text-sm text-zinc-500">No transactions yet. Payments you send will appear here.</p>
      ) : (
        <div className="space-y-6">
          {groups.map((g) => (
            <div key={g.label}>
              <div className="mb-2 flex items-baseline justify-between px-1">
                <h3 className="text-xs font-medium uppercase tracking-[0.08em] text-zinc-500">{g.label}</h3>
                {g.spent > 0n && <span className="font-mono text-xs tabular-nums text-zinc-500">{money(g.spent)} USDC spent</span>}
              </div>
              <ul className="space-y-2">
                {g.rows.map((r) => (
                  <li key={r.id} className="flex items-center gap-3 rounded-2xl bg-white/[0.03] px-3 py-3">
                    <span
                      className={cn(
                        'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl',
                        r.status === 'failed' ? 'bg-red-500/15 text-red-300' : r.sign === '+' ? 'bg-emerald-500/15 text-emerald-300' : 'bg-white/[0.06] text-zinc-300',
                      )}
                    >
                      {r.icon}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-zinc-100">{r.title}</p>
                      <p className="truncate text-xs text-zinc-500">
                        {time(r.timestamp)}
                        {r.detail ? ` · ${r.detail}` : ''}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      {r.amount !== undefined && (
                        <span
                          className={cn(
                            'font-mono text-sm tabular-nums',
                            r.status === 'failed' ? 'text-zinc-500 line-through' : r.sign === '+' ? 'text-emerald-300' : 'text-zinc-100',
                          )}
                        >
                          {r.sign}
                          {money(r.amount)}
                        </span>
                      )}
                      <span className="flex items-center gap-1.5">
                        {r.status === 'success' && <Pill tone="green">Confirmed</Pill>}
                        {r.status === 'failed' && <Pill tone="red">{r.localOnly ? 'Rejected' : 'Failed'}</Pill>}
                        {r.localOnly && <span className="text-[10px] text-zinc-600">this browser only</span>}
                        {r.txHash && (
                          <a
                            href={buildTxExplorerUrl(CHAIN_ID, r.txHash)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-zinc-500 transition hover:text-ember-400"
                            aria-label="View on explorer"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        )}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {total > limit && (
            <button className="w-full rounded-2xl border border-white/10 py-3 text-sm text-zinc-400 transition hover:bg-white/[0.04]" onClick={() => setLimit((l) => l + 25)}>
              Show more
            </button>
          )}
        </div>
      )}
      <p className="mt-5 text-xs text-zinc-600">
        Confirmed payments are read from the vault contract on Arc Testnet. Rejected attempts never reach the chain, so they are recorded
        only in this browser.
      </p>
    </Card>
  )
}
