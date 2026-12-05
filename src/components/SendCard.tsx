import { useState } from 'react'
import { toast } from 'sonner'
import { isAddress, type Address } from 'viem'
import { ArrowUpRight, ShieldAlert } from 'lucide-react'
import { TillGuardVaultAbi } from '@/contracts/TillGuardVault'
import { TxRevertedError, useTx } from '@/hooks/useTx'
import type { VaultState } from '@/hooks/useVault'
import { Button, Card, Label, Notice, inputClass } from '@/components/ui'
import { CHAIN_ID, describeError, money } from '@/lib/tillguard'
import { formatUsdc, parseUsdc } from '@/onchain-money'

type Props = {
  vault: Address
  state: VaultState
  onSuccess: () => void
  onFailed: (entry: { to: string; amount: string; memo: string; reason: string; txHash?: string }) => void
}

export function SendCard({ vault, state, onSuccess, onFailed }: Props) {
  const [to, setTo] = useState('')
  const [amount, setAmount] = useState('')
  const [memo, setMemo] = useState('')
  const [error, setError] = useState<string | null>(null)
  const { exec, phase, client, writeContractAsync, busy } = useTx()

  const canSpend = state.role !== 'viewer'
  const recipient = to.trim()
  const recipientOk = isAddress(recipient)
  let raw: bigint | null = null
  try {
    raw = amount.trim() ? parseUsdc(amount.trim()) : null
  } catch {
    raw = null
  }
  const overAllowance = raw !== null && raw > state.remaining
  const overBalance = raw !== null && raw > state.balance
  const ready = canSpend && recipientOk && raw !== null && raw > 0n && memo.length <= 140

  const send = async () => {
    if (!ready || raw === null || !client) return
    setError(null)
    const args = [recipient, raw, memo.trim()] as const
    try {
      await exec(
        (account) =>
          client.simulateContract({ account, address: vault, abi: TillGuardVaultAbi, functionName: 'spend', args }),
        () => writeContractAsync({ address: vault, abi: TillGuardVaultAbi, functionName: 'spend', args, chainId: CHAIN_ID }),
      )
      toast.success(`Sent ${formatUsdc(raw)} USDC`)
      setTo('')
      setAmount('')
      setMemo('')
      onSuccess()
    } catch (e) {
      const d = describeError(e)
      if (d.cancelled) return
      setError(d.message)
      if (d.rejectedByVault || e instanceof TxRevertedError) {
        onFailed({
          to: recipient,
          amount: raw.toString(),
          memo: memo.trim(),
          reason: d.message,
          txHash: e instanceof TxRevertedError ? e.hash : undefined,
        })
      }
      onSuccess()
    }
  }

  return (
    <Card title="Send USDC" subtitle="Paid from the vault. The contract checks every payment against today's allowance.">
      {!canSpend && (
        <div className="mb-4">
          <Notice tone="warn">
            This wallet is view-only for this vault. Ask the owner to add you as staff to send payments.
          </Notice>
        </div>
      )}
      <div className="space-y-4">
        <div>
          <Label htmlFor="to">Recipient</Label>
          <input
            id="to"
            className={`${inputClass} font-mono text-[13px]`}
            placeholder="0x..."
            value={to}
            onChange={(e) => setTo(e.target.value)}
            autoComplete="off"
            spellCheck={false}
            disabled={!canSpend}
          />
          {recipient.length > 0 && !recipientOk && <p className="mt-1.5 text-xs text-red-400">Enter a valid wallet address.</p>}
        </div>
        <div>
          <div className="flex items-center justify-between">
            <Label htmlFor="amount">Amount (USDC)</Label>
            <button
              type="button"
              className="mb-1.5 text-xs font-medium text-ember-400 hover:text-ember-300 disabled:opacity-40"
              disabled={!canSpend}
              onClick={() => {
                const max = state.remaining < state.balance ? state.remaining : state.balance
                setAmount(formatUsdc(max))
              }}
            >
              Max {money(state.remaining < state.balance ? state.remaining : state.balance)}
            </button>
          </div>
          <input
            id="amount"
            inputMode="decimal"
            className={`${inputClass} font-mono text-lg tabular-nums`}
            placeholder="0.00"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            disabled={!canSpend}
          />
          {amount.trim() && raw === null && <p className="mt-1.5 text-xs text-red-400">Enter a valid amount (up to 6 decimals).</p>}
        </div>
        <div>
          <Label htmlFor="memo">Note (optional)</Label>
          <input
            id="memo"
            className={inputClass}
            placeholder="Invoice 1042, bakery supplies"
            maxLength={140}
            value={memo}
            onChange={(e) => setMemo(e.target.value)}
            disabled={!canSpend}
          />
          <p className="mt-1.5 text-xs text-zinc-600">Notes are public onchain.</p>
        </div>

        {overAllowance && (
          <Notice tone="warn">
            <span className="flex gap-2">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              <span>
                This is above today's remaining {money(state.remaining)} USDC. The vault will refuse it, and the attempt is logged as failed.
              </span>
            </span>
          </Notice>
        )}
        {!overAllowance && overBalance && <Notice tone="warn">The vault only holds {money(state.balance)} USDC. Add funds first.</Notice>}
        {error && <Notice tone="error">{error}</Notice>}

        <Button onClick={() => void send()} disabled={!ready} loading={busy} className="h-12 w-full">
          {phase === 'checking' && 'Checking with the vault...'}
          {phase === 'wallet' && 'Confirm in your wallet...'}
          {phase === 'confirming' && 'Waiting for confirmation...'}
          {phase === 'idle' && (
            <>
              Send payment <ArrowUpRight className="h-4 w-4" aria-hidden />
            </>
          )}
        </Button>
      </div>
    </Card>
  )
}
