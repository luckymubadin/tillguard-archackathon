import { useState } from 'react'
import { toast } from 'sonner'
import { erc20Abi, type Address } from 'viem'
import { ArrowDownToLine } from 'lucide-react'
import { TillGuardVaultAbi } from '@/contracts/TillGuardVault'
import { useTx, useWalletUsdc } from '@/hooks/useTx'
import { Button, Card, Label, Notice, inputClass } from '@/components/ui'
import { CHAIN_ID, USDC_ADDRESS, describeError, money } from '@/lib/tillguard'
import { formatUsdc, parseUsdc } from '@/onchain-money'

export function FundCard({ vault, onSuccess }: { vault: Address; onSuccess: () => void }) {
  const [amount, setAmount] = useState('')
  const [step, setStep] = useState<'approve' | 'deposit' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const { exec, phase, client, writeContractAsync, busy } = useTx()
  const wallet = useWalletUsdc(vault)

  let raw: bigint | null = null
  try {
    raw = amount.trim() ? parseUsdc(amount.trim()) : null
  } catch {
    raw = null
  }
  const overWallet = raw !== null && wallet.balance !== undefined && raw > wallet.balance
  const ready = raw !== null && raw > 0n && !overWallet

  const fund = async () => {
    if (!ready || raw === null || !client) return
    setError(null)
    try {
      if ((wallet.allowance ?? 0n) < raw) {
        setStep('approve')
        const approveArgs = [vault, raw] as const
        await exec(
          (account) =>
            client.simulateContract({ account, address: USDC_ADDRESS, abi: erc20Abi, functionName: 'approve', args: approveArgs }),
          () => writeContractAsync({ address: USDC_ADDRESS, abi: erc20Abi, functionName: 'approve', args: approveArgs, chainId: CHAIN_ID }),
        )
      }
      setStep('deposit')
      const depositArgs = [raw] as const
      await exec(
        (account) =>
          client.simulateContract({ account, address: vault, abi: TillGuardVaultAbi, functionName: 'deposit', args: depositArgs }),
        () => writeContractAsync({ address: vault, abi: TillGuardVaultAbi, functionName: 'deposit', args: depositArgs, chainId: CHAIN_ID }),
      )
      toast.success(`Added ${formatUsdc(raw)} USDC to the vault`)
      setAmount('')
      void wallet.refetch()
      onSuccess()
    } catch (e) {
      const d = describeError(e)
      if (!d.cancelled) setError(d.message)
    } finally {
      setStep(null)
    }
  }

  const label = () => {
    if (phase === 'wallet') return step === 'approve' ? 'Approve USDC in your wallet...' : 'Confirm deposit in your wallet...'
    if (phase === 'confirming') return step === 'approve' ? 'Confirming approval...' : 'Confirming deposit...'
    if (phase === 'checking') return 'Checking...'
    return 'Add to vault'
  }

  return (
    <Card title="Add funds" subtitle="Move USDC from your wallet into the vault. Funds can only leave through allowance-checked payments.">
      <div className="space-y-4">
        <div>
          <div className="flex items-center justify-between">
            <Label htmlFor="fund">Amount (USDC)</Label>
            {wallet.balance !== undefined && (
              <button
                type="button"
                className="mb-1.5 text-xs font-medium text-ember-400 hover:text-ember-300"
                onClick={() => setAmount(formatUsdc(wallet.balance ?? 0n))}
              >
                Wallet {money(wallet.balance)}
              </button>
            )}
          </div>
          <input
            id="fund"
            inputMode="decimal"
            className={`${inputClass} font-mono text-lg tabular-nums`}
            placeholder="0.00"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
          {overWallet && <p className="mt-1.5 text-xs text-red-400">More than your wallet holds.</p>}
        </div>
        {error && <Notice tone="error">{error}</Notice>}
        <Button variant="ghost" onClick={() => void fund()} disabled={!ready} loading={busy} className="h-12 w-full">
          {!busy && <ArrowDownToLine className="h-4 w-4" aria-hidden />} {label()}
        </Button>
        <p className="text-xs text-zinc-600">The first deposit needs an approval, then the deposit itself: up to two wallet prompts.</p>
      </div>
    </Card>
  )
}
