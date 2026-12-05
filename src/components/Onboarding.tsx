import { useState } from 'react'
import { motion } from 'framer-motion'
import { toast } from 'sonner'
import { isAddress, type Address } from 'viem'
import { ConnectKitButton } from 'connectkit'
import { ArrowRight, Gauge, Lock, Users, Wallet } from 'lucide-react'
import { TillGuardFactoryAbi } from '@/contracts/TillGuardFactory'
import { useTx } from '@/hooks/useTx'
import { Button, Card, Label, Notice, inputClass } from '@/components/ui'
import { CHAIN_ID, FACTORY_ADDRESS, browserOffsetSeconds, describeError, formatOffset } from '@/lib/tillguard'
import { parseUsdc } from '@/onchain-money'

const FEATURES = [
  { icon: Gauge, title: 'A hard daily cap', body: 'The limit lives in a smart contract. A payment above today\'s allowance is refused, not just flagged.' },
  { icon: Lock, title: 'Owner-only controls', body: 'Only the wallet that created the vault can change the limit or add staff.' },
  { icon: Users, title: 'Staff can spend, safely', body: 'Give your team access to pay suppliers within the same daily budget.' },
]

export function OpenVaultForm({ onOpen, invalid }: { onOpen: (a: Address) => void; invalid?: boolean }) {
  const [value, setValue] = useState('')
  const valid = isAddress(value.trim())
  return (
    <form
      className="space-y-2"
      onSubmit={(e) => {
        e.preventDefault()
        if (valid) onOpen(value.trim() as Address)
      }}
    >
      <Label htmlFor="open-vault">Staff? Open a vault you were given</Label>
      <div className="flex gap-2">
        <input
          id="open-vault"
          className={`${inputClass} font-mono text-[13px]`}
          placeholder="Vault address 0x..."
          value={value}
          onChange={(e) => setValue(e.target.value)}
          autoComplete="off"
          spellCheck={false}
        />
        <Button type="submit" variant="ghost" disabled={!valid} aria-label="Open vault">
          <ArrowRight className="h-4 w-4" aria-hidden />
        </Button>
      </div>
      {invalid && <Notice tone="error">That address is not a TillGuard vault.</Notice>}
    </form>
  )
}

export function Landing({ onOpen, invalid }: { onOpen: (a: Address) => void; invalid?: boolean }) {
  return (
    <div className="mx-auto max-w-3xl px-4 pb-24 pt-14 sm:px-6 sm:pt-20">
      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 120, damping: 20 }}>
        <p className="mb-4 inline-flex rounded-full bg-ember-500/10 px-3 py-1 text-[11px] font-medium uppercase tracking-[0.1em] text-ember-300 ring-1 ring-ember-500/25">
          USDC spending control on Arc
        </p>
        <h1 className="font-display text-4xl font-bold leading-[1.05] tracking-[-0.03em] text-zinc-50 text-balance sm:text-6xl">
          Spend freely.
          <br />
          <span className="text-ember-400">Within limits you set.</span>
        </h1>
        <p className="mt-5 max-w-xl text-base text-zinc-400 text-pretty">
          TillGuard is a USDC vault for your business with a daily spending limit enforced onchain. Fund it, set the cap, and pay suppliers
          without ever being able to overspend.
        </p>
        <div className="mt-8 flex flex-wrap items-center gap-3">
          <ConnectKitButton.Custom>
            {({ show }) => (
              <Button onClick={show} className="h-12 px-7">
                <Wallet className="h-4 w-4" aria-hidden /> Connect wallet to start
              </Button>
            )}
          </ConnectKitButton.Custom>
          <span className="text-sm text-zinc-500">Runs on Arc Testnet with test USDC.</span>
        </div>
      </motion.div>

      <div className="mt-14 grid gap-4 sm:grid-cols-3">
        {FEATURES.map((f, i) => (
          <motion.div
            key={f.title}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 + i * 0.07, type: 'spring', stiffness: 120, damping: 20 }}
            className="rounded-3xl border border-white/[0.06] bg-char-900/70 p-5"
          >
            <f.icon className="mb-3 h-5 w-5 text-ember-400" aria-hidden />
            <h3 className="font-display text-sm font-semibold text-zinc-100">{f.title}</h3>
            <p className="mt-1 text-sm text-zinc-500 text-pretty">{f.body}</p>
          </motion.div>
        ))}
      </div>

      <div className="mt-10 max-w-md">
        <OpenVaultForm onOpen={onOpen} invalid={invalid} />
      </div>
    </div>
  )
}

export function CreateVault({ onCreated, onOpen, invalid }: { onCreated: () => void; onOpen: (a: Address) => void; invalid?: boolean }) {
  const [limit, setLimit] = useState('500')
  const [error, setError] = useState<string | null>(null)
  const { exec, phase, client, writeContractAsync, busy } = useTx()
  const offset = Math.max(-50400, Math.min(50400, browserOffsetSeconds()))

  let parsed: bigint | null = null
  try {
    parsed = limit.trim() ? parseUsdc(limit.trim()) : null
  } catch {
    parsed = null
  }
  const valid = parsed !== null && parsed > 0n

  const create = async () => {
    if (!valid || parsed === null || !FACTORY_ADDRESS || !client) return
    setError(null)
    const args = [parsed, offset] as const
    const factory = FACTORY_ADDRESS
    try {
      await exec(
        (account) =>
          client.simulateContract({ account, address: factory, abi: TillGuardFactoryAbi, functionName: 'createVault', args }),
        () => writeContractAsync({ address: factory, abi: TillGuardFactoryAbi, functionName: 'createVault', args, chainId: CHAIN_ID }),
      )
      toast.success('Your vault is live.')
      onCreated()
    } catch (e) {
      const d = describeError(e)
      if (!d.cancelled) setError(d.message)
    }
  }

  return (
    <div className="mx-auto max-w-lg px-4 pb-24 pt-10 sm:px-6 sm:pt-16">
      <Card title="Create your vault" subtitle="One vault per wallet. You become its owner and the only person who can change the limit.">
        <div className="space-y-4">
          <div>
            <Label htmlFor="limit">Daily spending limit (USDC)</Label>
            <input
              id="limit"
              inputMode="decimal"
              className={`${inputClass} font-mono text-lg tabular-nums`}
              value={limit}
              onChange={(e) => setLimit(e.target.value)}
              placeholder="500"
            />
          </div>
          <Notice>
            The limit resets every day at your local midnight ({formatOffset(offset)}, detected from this device). Your balance is never
            touched by the reset.
          </Notice>
          {!FACTORY_ADDRESS && <Notice tone="error">TillGuard is not configured: the factory address is missing.</Notice>}
          {error && <Notice tone="error">{error}</Notice>}
          <Button onClick={() => void create()} disabled={!valid || !FACTORY_ADDRESS} loading={busy} className="h-12 w-full">
            {phase === 'checking' && 'Checking...'}
            {phase === 'wallet' && 'Confirm in your wallet...'}
            {phase === 'confirming' && 'Creating vault...'}
            {phase === 'idle' && 'Create vault'}
          </Button>
          <p className="text-center text-xs text-zinc-600">This sends one transaction. Gas is paid in USDC on Arc.</p>
        </div>
      </Card>
      <div className="mt-8">
        <OpenVaultForm onOpen={onOpen} invalid={invalid} />
      </div>
    </div>
  )
}
