import { useCallback, useState } from 'react'
import { useAccount, useReadContract, useReadContracts } from 'wagmi'
import { isAddress, zeroAddress, type Address } from 'viem'
import { TillGuardFactoryAbi } from '@/contracts/TillGuardFactory'
import { TillGuardVaultAbi } from '@/contracts/TillGuardVault'
import { CHAIN_ID, FACTORY_ADDRESS } from '@/lib/tillguard'

const SHARED_KEY = 'tillguard:shared-vault'

function initialShared(): Address | undefined {
  try {
    const fromUrl = new URLSearchParams(window.location.search).get('vault')
    if (fromUrl && isAddress(fromUrl)) return fromUrl
    const stored = localStorage.getItem(SHARED_KEY)
    if (stored && isAddress(stored)) return stored
  } catch {
    /* storage unavailable */
  }
  return undefined
}

/** Resolves which vault the dashboard shows: a shared (staff) vault, else the connected wallet's own. */
export function useVaultAddress() {
  const { address } = useAccount()
  const [shared, setShared] = useState<Address | undefined>(initialShared)

  const own = useReadContract({
    address: FACTORY_ADDRESS,
    abi: TillGuardFactoryAbi,
    functionName: 'vaultOf',
    args: address ? [address] : undefined,
    chainId: CHAIN_ID,
    query: { enabled: Boolean(address && FACTORY_ADDRESS) },
  })

  const sharedCheck = useReadContract({
    address: FACTORY_ADDRESS,
    abi: TillGuardFactoryAbi,
    functionName: 'isVault',
    args: shared ? [shared] : undefined,
    chainId: CHAIN_ID,
    query: { enabled: Boolean(shared && FACTORY_ADDRESS) },
  })

  const openShared = useCallback((next: Address) => {
    try {
      localStorage.setItem(SHARED_KEY, next)
    } catch {
      /* ignore */
    }
    setShared(next)
  }, [])

  const closeShared = useCallback(() => {
    try {
      localStorage.removeItem(SHARED_KEY)
      const url = new URL(window.location.href)
      url.searchParams.delete('vault')
      window.history.replaceState(null, '', url.pathname + url.search)
    } catch {
      /* ignore */
    }
    setShared(undefined)
  }, [])

  const ownVault = own.data && own.data !== zeroAddress ? (own.data) : undefined
  const sharedValid = sharedCheck.data === true
  const sharedInvalid = Boolean(shared) && sharedCheck.isSuccess && sharedCheck.data === false

  const vault = shared && sharedValid ? shared : shared ? undefined : ownVault
  const loading =
    (Boolean(address) && own.isLoading && !shared) || (Boolean(shared) && sharedCheck.isLoading)

  return {
    vault,
    isShared: Boolean(shared && sharedValid),
    sharedInvalid,
    hasOwnVault: Boolean(ownVault),
    loading,
    openShared,
    closeShared,
    refetchOwn: own.refetch,
  }
}

export type Role = 'owner' | 'staff' | 'viewer'

export type VaultState = {
  limit: bigint
  spent: bigint
  remaining: bigint
  nextReset: number
  balance: bigint
  utcOffset: number
  owner: Address
  role: Role
}

/** Live vault figures, polled and refreshed after every transaction. */
export function useVaultState(vault: Address | undefined) {
  const { address } = useAccount()
  const base = { address: vault, abi: TillGuardVaultAbi, chainId: CHAIN_ID } as const

  const q = useReadContracts({
    contracts: [
      { ...base, functionName: 'dailyLimit' },
      { ...base, functionName: 'spentToday' },
      { ...base, functionName: 'remainingToday' },
      { ...base, functionName: 'nextResetTimestamp' },
      { ...base, functionName: 'vaultBalance' },
      { ...base, functionName: 'utcOffset' },
      { ...base, functionName: 'owner' },
      { ...base, functionName: 'isOperator', args: [address ?? zeroAddress] },
    ],
    query: { enabled: Boolean(vault), refetchInterval: 6000 },
  })

  const r = q.data
  let state: VaultState | undefined
  if (r && r.every((x) => x.status === 'success')) {
    const owner = r[6].result as Address
    const isStaff = r[7].result as boolean
    const isOwner = Boolean(address && owner.toLowerCase() === address.toLowerCase())
    state = {
      limit: r[0].result as bigint,
      spent: r[1].result as bigint,
      remaining: r[2].result as bigint,
      nextReset: Number(r[3].result),
      balance: r[4].result as bigint,
      utcOffset: Number(r[5].result),
      owner,
      role: isOwner ? 'owner' : isStaff ? 'staff' : 'viewer',
    }
  }

  return { state, isLoading: q.isLoading, isError: q.isError, refetch: q.refetch }
}
