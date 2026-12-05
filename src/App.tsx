import { useAccount } from 'wagmi'
import { Header } from '@/components/Header'
import { Dashboard } from '@/components/Dashboard'
import { CreateVault, Landing } from '@/components/Onboarding'
import { Notice } from '@/components/ui'
import { useVaultAddress } from '@/hooks/useVault'
import { DEPLOY_BLOCK, FACTORY_ADDRESS } from '@/lib/tillguard'

export default function App() {
  const { isConnected } = useAccount()
  const v = useVaultAddress()

  let body
  if (!FACTORY_ADDRESS || DEPLOY_BLOCK === undefined) {
    body = (
      <div className="mx-auto max-w-lg px-4 pt-16">
        <Notice tone="error">TillGuard is not configured: the factory address or deployment block is missing from the environment.</Notice>
      </div>
    )
  } else if (v.vault) {
    body = <Dashboard key={v.vault} vault={v.vault} isShared={v.isShared} onLeave={v.closeShared} />
  } else if (v.loading) {
    body = (
      <div className="mx-auto max-w-lg px-4 pt-16" aria-busy>
        <div className="h-64 animate-shimmer rounded-3xl bg-char-900/80" />
      </div>
    )
  } else if (!isConnected) {
    body = <Landing onOpen={v.openShared} invalid={v.sharedInvalid} />
  } else {
    body = <CreateVault onCreated={() => void v.refetchOwn()} onOpen={v.openShared} invalid={v.sharedInvalid} />
  }

  return (
    <div className="min-h-dvh">
      <Header />
      <main>{body}</main>
    </div>
  )
}
