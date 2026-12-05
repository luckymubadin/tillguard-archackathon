import { useCallback } from 'react'
import { useAccount, useSwitchChain } from 'wagmi'
import { ConnectKitButton } from 'connectkit'
import type { Address } from 'viem'
import { ExternalLink, LogOut } from 'lucide-react'
import { useVaultState } from '@/hooks/useVault'
import { activeStaff, useHistory } from '@/hooks/useHistory'
import { useFailedAttempts } from '@/lib/failed'
import { AllowanceCard } from '@/components/AllowanceCard'
import { SendCard } from '@/components/SendCard'
import { FundCard } from '@/components/FundCard'
import { OwnerControls } from '@/components/OwnerControls'
import { HistoryCard } from '@/components/HistoryCard'
import { Button, Notice, Pill } from '@/components/ui'
import { CHAIN_ID, shortAddress } from '@/lib/tillguard'
import { buildAddressExplorerUrl } from '@/onchain-facts'

const ROLE_LABEL = { owner: 'Owner', staff: 'Staff', viewer: 'View only' } as const

export function Dashboard({ vault, isShared, onLeave }: { vault: Address; isShared: boolean; onLeave: () => void }) {
  const { address, isConnected, chainId } = useAccount()
  const { switchChain, isPending: switching } = useSwitchChain()
  const { state, isLoading, isError, refetch } = useVaultState(vault)
  const history = useHistory(vault)
  const { failed, addFailed } = useFailedAttempts(vault)

  const refresh = useCallback(() => {
    void refetch()
    void history.refetch()
  }, [refetch, history])

  return (
    <div className="mx-auto max-w-6xl px-4 pb-28 pt-6 sm:px-6 sm:pt-8">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {state && <Pill tone={state.role === 'owner' ? 'ember' : 'neutral'}>{ROLE_LABEL[state.role]}</Pill>}
          <a
            href={buildAddressExplorerUrl(CHAIN_ID, vault)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 font-mono text-xs text-zinc-500 transition hover:text-ember-400"
          >
            Vault {shortAddress(vault)} <ExternalLink className="h-3 w-3" aria-hidden />
          </a>
        </div>
        {isShared && (
          <Button variant="ghost" className="min-h-[36px] px-3 text-xs" onClick={onLeave}>
            <LogOut className="h-3.5 w-3.5" aria-hidden /> Leave this vault
          </Button>
        )}
      </div>

      <div className="mb-5 space-y-3 empty:hidden">
        {!isConnected && (
          <Notice tone="info">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span>You are viewing this vault read-only. Connect your wallet to send payments.</span>
              <ConnectKitButton.Custom>
                {({ show }) => (
                  <Button className="min-h-[36px] px-4 text-xs" onClick={show}>
                    Connect wallet
                  </Button>
                )}
              </ConnectKitButton.Custom>
            </div>
          </Notice>
        )}
        {isConnected && chainId !== CHAIN_ID && (
          <Notice tone="warn">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span>Your wallet is on another network. TillGuard runs on Arc Testnet.</span>
              <Button className="min-h-[36px] px-4 text-xs" loading={switching} onClick={() => switchChain({ chainId: CHAIN_ID })}>
                Switch to Arc Testnet
              </Button>
            </div>
          </Notice>
        )}
      </div>

      {isError && !state ? (
        <Notice tone="error">Could not read this vault from Arc Testnet. Check your connection; it will retry automatically.</Notice>
      ) : !state || isLoading ? (
        <div className="grid gap-5 lg:grid-cols-12" aria-busy>
          <div className="h-80 animate-shimmer rounded-3xl bg-char-900/80 lg:col-span-7" />
          <div className="h-80 animate-shimmer rounded-3xl bg-char-900/80 lg:col-span-5" />
        </div>
      ) : (
        <div className="grid items-start gap-5 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <AllowanceCard state={state} onDayRollover={refresh} />
          </div>
          <div className="space-y-5 lg:col-span-5 lg:row-span-2">
            <SendCard vault={vault} state={state} onSuccess={refresh} onFailed={addFailed} />
            {isConnected && <FundCard vault={vault} onSuccess={refresh} />}
            <OwnerControls vault={vault} state={state} staff={activeStaff(history.data)} onSuccess={refresh} />
          </div>
          <div className="lg:col-span-7">
            <HistoryCard
              items={history.data ?? []}
              failed={failed}
              me={address}
              loading={history.isLoading}
              error={history.isError}
            />
          </div>
        </div>
      )}
    </div>
  )
}
