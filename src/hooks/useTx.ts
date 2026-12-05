import { useCallback, useState } from 'react'
import { useAccount, usePublicClient, useSwitchChain, useWriteContract } from 'wagmi'
import { BaseError, UnauthorizedProviderError, erc20Abi, zeroAddress, type Address, type Hex } from 'viem'
import { useReadContracts } from 'wagmi'
import { CHAIN_ID, USDC_ADDRESS } from '@/lib/tillguard'

export type TxPhase = 'idle' | 'checking' | 'wallet' | 'confirming'

export class TxRevertedError extends Error {
  hash: Hex
  constructor(hash: Hex) {
    super('The transaction was mined but reverted.')
    this.hash = hash
  }
}

/**
 * Shared transaction runner: switches to Arc Testnet, dry-runs the call, asks the wallet to sign,
 * then waits for the real receipt. Nothing is reported as done until the receipt says so.
 */
type Eip1193 = { request: (args: { method: string; params?: unknown }) => Promise<unknown> }

const sameAddress = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()

function isUnauthorized(err: unknown): boolean {
  if (err instanceof BaseError && err.walk((e) => e instanceof UnauthorizedProviderError)) return true
  return typeof err === 'object' && err !== null && (err as { code?: unknown }).code === 4100
}

export function useTx() {
  const { address, chainId, connector } = useAccount()
  const { switchChainAsync } = useSwitchChain()
  const { writeContractAsync } = useWriteContract()
  const client = usePublicClient({ chainId: CHAIN_ID })
  const [phase, setPhase] = useState<TxPhase>('idle')

  /** The EIP-1193 provider of the wallet this session is connected with (never window.ethereum by guess). */
  const getWalletProvider = useCallback(async (): Promise<Eip1193> => {
    const provider = (await connector?.getProvider()) as Eip1193 | undefined
    if (!provider?.request) throw new Error('Your wallet is not available. Reconnect it and try again.')
    return provider
  }, [connector])

  const authorizedAccounts = useCallback(async (): Promise<string[]> => {
    const provider = await getWalletProvider()
    const accounts = (await provider.request({ method: 'eth_accounts' })) as string[]
    return Array.isArray(accounts) ? accounts : []
  }, [getWalletProvider])

  /**
   * Asks the wallet to grant this site access again (the wallet shows its own approval prompt).
   * Wallets scope site permissions to accounts and networks; a grant made before Arc Testnet was
   * added does not cover it, and the wallet then refuses to sign with "not authorized".
   */
  const requestAuthorization = useCallback(
    async (expected: Address) => {
      const provider = await getWalletProvider()
      await provider.request({ method: 'wallet_requestPermissions', params: [{ eth_accounts: {} }] })
      const accounts = await authorizedAccounts()
      if (!accounts.some((a) => sameAddress(a, expected))) {
        throw new Error('The wallet authorized a different account than the one TillGuard is connected to. Disconnect and reconnect, then pick the same account.')
      }
    },
    [authorizedAccounts, getWalletProvider],
  )

  const exec = useCallback(
    async (simulate: (account: Address) => Promise<unknown>, send: () => Promise<Hex>): Promise<Hex> => {
      if (!address || !client) throw new Error('Connect your wallet first.')
      try {
        if (chainId !== CHAIN_ID) await switchChainAsync({ chainId: CHAIN_ID })
        setPhase('checking')
        // The account that signs must be one the wallet has authorized for this site.
        const accounts = await authorizedAccounts()
        if (!accounts.some((a) => sameAddress(a, address))) {
          setPhase('wallet')
          await requestAuthorization(address)
          setPhase('checking')
        }
        await simulate(address)
        setPhase('wallet')
        let hash: Hex
        try {
          hash = await send()
        } catch (e) {
          if (!isUnauthorized(e)) throw e
          // Wallet refused to sign for this site/network: request a fresh grant, then retry once.
          await requestAuthorization(address)
          hash = await send()
        }
        setPhase('confirming')
        const receipt = await client.waitForTransactionReceipt({ hash })
        if (receipt.status !== 'success') throw new TxRevertedError(hash)
        return hash
      } finally {
        setPhase('idle')
      }
    },
    [address, authorizedAccounts, chainId, client, requestAuthorization, switchChainAsync],
  )

  return { exec, phase, client, writeContractAsync, busy: phase !== 'idle' }
}

/** The connected wallet's USDC (ERC-20 view, the single Arc USDC balance) and its allowance to a spender. */
export function useWalletUsdc(spender?: Address) {
  const { address } = useAccount()
  const q = useReadContracts({
    contracts: [
      { address: USDC_ADDRESS, abi: erc20Abi, functionName: 'balanceOf', args: [address ?? zeroAddress], chainId: CHAIN_ID },
      {
        address: USDC_ADDRESS,
        abi: erc20Abi,
        functionName: 'allowance',
        args: [address ?? zeroAddress, spender ?? zeroAddress],
        chainId: CHAIN_ID,
      },
    ],
    query: { enabled: Boolean(address), refetchInterval: 8000 },
  })
  const balance = q.data?.[0]?.status === 'success' ? (q.data[0].result) : undefined
  const allowance = q.data?.[1]?.status === 'success' ? (q.data[1].result) : undefined
  return { balance, allowance, isLoading: q.isLoading, refetch: q.refetch }
}
