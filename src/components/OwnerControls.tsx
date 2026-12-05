import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { isAddress, type Address } from 'viem'
import { Copy, Lock, ShieldCheck, UserMinus, UserPlus } from 'lucide-react'
import { TillGuardVaultAbi } from '@/contracts/TillGuardVault'
import { useTx } from '@/hooks/useTx'
import type { VaultState } from '@/hooks/useVault'
import { Button, Card, Label, Notice, inputClass } from '@/components/ui'
import { CHAIN_ID, browserOffsetSeconds, describeError, formatOffset, money, shortAddress } from '@/lib/tillguard'
import { buildShareLink } from '@/lib/share'
import { formatUsdc, parseUsdc } from '@/onchain-money'

type Props = { vault: Address; state: VaultState; staff: Address[]; onSuccess: () => void }

export function OwnerControls({ vault, state, staff, onSuccess }: Props) {
  const isOwner = state.role === 'owner'
  const [limit, setLimit] = useState(() => formatUsdc(state.limit))
  const [newStaff, setNewStaff] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [link, setLink] = useState<string | null>(null)
  const { exec, client, writeContractAsync, busy } = useTx()

  useEffect(() => {
    let live = true
    void buildShareLink(`/?vault=${vault}`).then((l) => live && setLink(l))
    return () => {
      live = false
    }
  }, [vault])

  if (!isOwner) {
    return (
      <Card title="Limit controls">
        <div className="flex gap-3 rounded-2xl bg-white/[0.03] p-4">
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-zinc-500" aria-hidden />
          <p className="text-sm text-zinc-400 text-pretty">
            Only the vault owner (<span className="font-mono text-zinc-300">{shortAddress(state.owner)}</span>) can change the daily limit or
            manage staff. The contract rejects every other wallet.
          </p>
        </div>
      </Card>
    )
  }

  let rawLimit: bigint | null = null
  try {
    rawLimit = limit.trim() ? parseUsdc(limit.trim()) : null
  } catch {
    rawLimit = null
  }
  const staffOk = isAddress(newStaff.trim())
  const browserOffset = Math.max(-50400, Math.min(50400, browserOffsetSeconds()))

  const run = async (success: string, simulate: (a: Address) => Promise<unknown>, send: () => Promise<`0x${string}`>) => {
    setError(null)
    try {
      await exec(simulate, send)
      toast.success(success)
      onSuccess()
      return true
    } catch (e) {
      const d = describeError(e)
      if (!d.cancelled) setError(d.message)
      return false
    }
  }

  const base = { address: vault, abi: TillGuardVaultAbi } as const

  const updateLimit = () => {
    if (rawLimit === null || !client) return
    const args = [rawLimit] as const
    void run(
      'Daily limit updated',
      (account) => client.simulateContract({ account, ...base, functionName: 'setDailyLimit', args }),
      () => writeContractAsync({ ...base, functionName: 'setDailyLimit', args, chainId: CHAIN_ID }),
    )
  }

  const setStaff = async (operator: Address, allowed: boolean) => {
    if (!client) return
    const args = [operator, allowed] as const
    const ok = await run(
      allowed ? 'Staff member added' : 'Staff member removed',
      (account) => client.simulateContract({ account, ...base, functionName: 'setOperator', args }),
      () => writeContractAsync({ ...base, functionName: 'setOperator', args, chainId: CHAIN_ID }),
    )
    if (ok && allowed) setNewStaff('')
  }

  const syncTimezone = () => {
    if (!client) return
    const args = [browserOffset] as const
    void run(
      'Timezone updated',
      (account) => client.simulateContract({ account, ...base, functionName: 'setUtcOffset', args }),
      () => writeContractAsync({ ...base, functionName: 'setUtcOffset', args, chainId: CHAIN_ID }),
    )
  }

  const copyLink = async () => {
    if (!link) return
    try {
      await navigator.clipboard.writeText(link)
      toast.success('Staff link copied')
    } catch {
      toast.error('Could not copy. Select the link and copy it manually.')
    }
  }

  return (
    <Card
      title="Owner controls"
      subtitle="Only your wallet can use these. The contract checks the caller on every change."
      action={<ShieldCheck className="h-5 w-5 text-ember-400" aria-hidden />}
    >
      <div className="space-y-6">
        <div>
          <Label htmlFor="newlimit">Daily limit (USDC)</Label>
          <div className="flex gap-2">
            <input
              id="newlimit"
              inputMode="decimal"
              className={`${inputClass} font-mono tabular-nums`}
              value={limit}
              onChange={(e) => setLimit(e.target.value)}
            />
            <Button onClick={updateLimit} disabled={rawLimit === null || rawLimit === state.limit} loading={busy}>
              Update
            </Button>
          </div>
          <p className="mt-1.5 text-xs text-zinc-600">Currently {money(state.limit)} USDC. Changes apply immediately, including to today.</p>
        </div>

        <div>
          <Label htmlFor="staff">Staff who can spend</Label>
          {staff.length === 0 ? (
            <p className="mb-3 text-sm text-zinc-500">No staff yet. Only you can send payments.</p>
          ) : (
            <ul className="mb-3 space-y-2">
              {staff.map((s) => (
                <li key={s} className="flex items-center justify-between rounded-2xl bg-white/[0.03] py-2 pl-4 pr-2">
                  <span className="font-mono text-[13px] text-zinc-300">{shortAddress(s)}</span>
                  <Button variant="danger" className="min-h-[36px] px-3 text-xs" disabled={busy} onClick={() => void setStaff(s, false)}>
                    <UserMinus className="h-3.5 w-3.5" aria-hidden /> Remove
                  </Button>
                </li>
              ))}
            </ul>
          )}
          <div className="flex gap-2">
            <input
              id="staff"
              className={`${inputClass} font-mono text-[13px]`}
              placeholder="Staff wallet 0x..."
              value={newStaff}
              onChange={(e) => setNewStaff(e.target.value)}
              autoComplete="off"
              spellCheck={false}
            />
            <Button variant="ghost" disabled={!staffOk} loading={busy} onClick={() => void setStaff(newStaff.trim() as Address, true)} aria-label="Add staff">
              <UserPlus className="h-4 w-4" aria-hidden />
            </Button>
          </div>
          <p className="mt-1.5 text-xs text-zinc-600">Staff spend from the same daily limit. They can never change it.</p>
        </div>

        <div>
          <Label>Staff link</Label>
          <div className="flex gap-2">
            <input readOnly className={`${inputClass} font-mono text-xs`} value={link ?? 'Preparing link...'} onFocus={(e) => e.currentTarget.select()} />
            <Button variant="ghost" onClick={() => void copyLink()} disabled={!link} aria-label="Copy staff link">
              <Copy className="h-4 w-4" aria-hidden />
            </Button>
          </div>
          <p className="mt-1.5 text-xs text-zinc-600">Opens this vault for your staff. The link grants no access by itself: they still need to be added above.</p>
        </div>

        {browserOffset !== state.utcOffset && (
          <Notice tone="warn">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span>
                Daily reset follows {formatOffset(state.utcOffset)}, but this device is on {formatOffset(browserOffset)} (daylight saving?).
              </span>
              <Button variant="ghost" className="min-h-[36px] px-3 text-xs" onClick={syncTimezone} disabled={busy}>
                Match this device
              </Button>
            </div>
          </Notice>
        )}
        {error && <Notice tone="error">{error}</Notice>}
      </div>
    </Card>
  )
}
