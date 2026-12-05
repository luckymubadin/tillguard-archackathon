import { useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { Clock, Lock, Vault as VaultIcon } from 'lucide-react'
import type { VaultState } from '@/hooks/useVault'
import { Card, Pill } from '@/components/ui'
import { cn, formatCountdown, formatOffset, money } from '@/lib/tillguard'

function Stat({ label, value, tone }: { label: string; value: string; tone?: 'ember' | 'red' }) {
  return (
    <div className="rounded-2xl bg-white/[0.03] px-4 py-3">
      <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-zinc-500">{label}</p>
      <p className={cn('mt-1 font-mono text-lg font-medium tabular-nums', tone === 'ember' ? 'text-ember-400' : tone === 'red' ? 'text-red-400' : 'text-zinc-100')}>
        {value}
      </p>
    </div>
  )
}

export function AllowanceCard({ state, onDayRollover }: { state: VaultState; onDayRollover: () => void }) {
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000))
  const rolled = useRef<number>(0)

  useEffect(() => {
    const t = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 1000)
    return () => clearInterval(t)
  }, [])

  const secondsLeft = state.nextReset - now
  useEffect(() => {
    if (secondsLeft <= 0 && rolled.current !== state.nextReset) {
      rolled.current = state.nextReset
      onDayRollover()
    }
  }, [secondsLeft, state.nextReset, onDayRollover])

  const pctTimes100 = state.limit === 0n ? 10000 : Number((state.spent * 10000n) / state.limit)
  const pct = Math.min(100, pctTimes100 / 100)
  const exhausted = state.remaining === 0n
  const warn = pct >= 80
  const barColor = exhausted ? 'bg-red-500' : warn ? 'bg-ember-400' : 'bg-ember-500'

  return (
    <Card
      title="Today's allowance"
      action={
        <Pill tone="neutral">
          <Clock className="h-3 w-3" aria-hidden />
          <span className="font-mono tabular-nums">Resets in {formatCountdown(secondsLeft)}</span>
        </Pill>
      }
    >
      <div>
        <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-zinc-500">Left to spend</p>
        <div className="mt-1 flex items-baseline gap-2">
          <motion.span
            key={state.remaining.toString()}
            initial={{ opacity: 0.4, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ type: 'spring', stiffness: 200, damping: 22 }}
            className={cn('font-display text-5xl font-bold tracking-[-0.03em] tabular-nums sm:text-6xl', exhausted ? 'text-red-400' : 'text-zinc-50')}
          >
            {money(state.remaining)}
          </motion.span>
          <span className="font-display text-lg text-zinc-500">USDC</span>
        </div>
        <p className="mt-1 text-sm text-zinc-500">
          {exhausted ? 'Daily limit reached. Payments are refused until the reset.' : `of ${money(state.limit)} USDC for today`}
        </p>
      </div>

      <div className="mt-6" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)} aria-label="Share of the daily limit spent">
        <div className="h-3 overflow-hidden rounded-full bg-white/[0.06]">
          <motion.div
            className={cn('h-full w-full origin-left rounded-full', barColor)}
            initial={{ scaleX: 0 }}
            animate={{ scaleX: pct / 100 }}
            transition={{ type: 'spring', stiffness: 90, damping: 20 }}
          />
        </div>
        <div className="mt-2 flex justify-between text-xs tabular-nums text-zinc-500">
          <span>{pct.toFixed(pct > 0 && pct < 10 ? 1 : 0)}% used</span>
          <span>Resets at local midnight ({formatOffset(state.utcOffset)})</span>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Stat label="Daily limit" value={`${money(state.limit)}`} />
        <Stat label="Spent today" value={`${money(state.spent)}`} tone={warn ? 'ember' : undefined} />
        <Stat label="Remaining" value={`${money(state.remaining)}`} tone={exhausted ? 'red' : undefined} />
      </div>

      <div className="mt-4 flex items-center justify-between rounded-2xl border border-white/[0.06] px-4 py-3">
        <span className="flex items-center gap-2 text-sm text-zinc-400">
          <VaultIcon className="h-4 w-4 text-zinc-500" aria-hidden /> Vault balance
        </span>
        <span className="font-mono text-sm tabular-nums text-zinc-100">{money(state.balance)} USDC</span>
      </div>
      <p className="mt-3 flex items-center gap-1.5 text-xs text-zinc-600">
        <Lock className="h-3 w-3" aria-hidden /> The reset only starts a new day's count. It never changes the vault balance.
      </p>
    </Card>
  )
}
