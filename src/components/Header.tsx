import { ConnectKitButton } from 'connectkit'
import { useAccount } from 'wagmi'
import { ShieldCheck, Wallet } from 'lucide-react'
import { TokenUSDC } from '@web3icons/react'
import { useWalletUsdc } from '@/hooks/useTx'
import { money, shortAddress } from '@/lib/tillguard'

function WalletChip() {
  const { address } = useAccount()
  const { balance } = useWalletUsdc()
  return (
    <ConnectKitButton.Custom>
      {({ isConnected, show }) =>
        isConnected && address ? (
          <button
            onClick={show}
            className="flex min-h-[44px] items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.04] pl-3 pr-4 text-left transition hover:bg-white/[0.08]"
            aria-label="Wallet details"
          >
            <TokenUSDC variant="branded" size={22} />
            <span className="leading-tight">
              <span className="block font-mono text-[13px] tabular-nums text-zinc-100">
                {balance === undefined ? '...' : money(balance)} <span className="text-zinc-500">USDC</span>
              </span>
              <span className="block font-mono text-[11px] text-zinc-500">{shortAddress(address)}</span>
            </span>
          </button>
        ) : (
          <button
            onClick={show}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-2xl bg-ember-500 px-5 text-sm font-semibold text-char-950 transition hover:bg-ember-400 active:scale-[0.98]"
          >
            <Wallet className="h-4 w-4" aria-hidden /> Connect wallet
          </button>
        )
      }
    </ConnectKitButton.Custom>
  )
}

export function Header() {
  return (
    <header className="sticky top-0 z-30 border-b border-white/[0.05] bg-char-950/75 backdrop-blur-xl">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-ember-500/15 text-ember-400 ring-1 ring-ember-500/30">
            <ShieldCheck className="h-5 w-5" aria-hidden />
          </div>
          <div className="leading-tight">
            <p className="font-display text-lg font-semibold tracking-tight text-zinc-50">TillGuard</p>
            <p className="hidden text-[11px] uppercase tracking-[0.1em] text-zinc-500 sm:block">Arc Testnet</p>
          </div>
        </div>
        <WalletChip />
      </div>
    </header>
  )
}
