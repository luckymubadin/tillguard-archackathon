import { useQuery } from '@tanstack/react-query'
import { usePublicClient } from 'wagmi'
import type { Address, Hex } from 'viem'
import { TillGuardVaultAbi } from '@/contracts/TillGuardVault'
import { CHAIN_ID, DEPLOY_BLOCK } from '@/lib/tillguard'

type Base = { id: string; blockNumber: bigint; logIndex: number; txHash: Hex; timestamp: number }

export type ActivityItem =
  | (Base & { kind: 'spent'; spender: Address; to: Address; amount: bigint; day: bigint; memo: string })
  | (Base & { kind: 'deposit'; from: Address; amount: bigint })
  | (Base & { kind: 'limit'; oldLimit: bigint; newLimit: bigint })
  | (Base & { kind: 'staff'; operator: Address; allowed: boolean })

type Stored = { lastBlock: bigint; items: ActivityItem[] }

const cacheKey = (vault: string) => `tillguard:history:${vault.toLowerCase()}`

const replacer = (_k: string, v: unknown) => (typeof v === 'bigint' ? { __bigint: v.toString() } : v)
const reviver = (_k: string, v: unknown) => {
  if (v && typeof v === 'object' && '__bigint' in v) return BigInt((v as { __bigint: string }).__bigint)
  return v
}

function readCache(vault: string): Stored | undefined {
  try {
    const raw = localStorage.getItem(cacheKey(vault))
    return raw ? (JSON.parse(raw, reviver) as Stored) : undefined
  } catch {
    return undefined
  }
}

function writeCache(vault: string, stored: Stored) {
  try {
    localStorage.setItem(cacheKey(vault), JSON.stringify(stored, replacer))
  } catch {
    /* cache is an optimisation only */
  }
}

/**
 * Reads the vault's event log. The scan starts at the factory deployment block (no vault can
 * predate it), resumes from the last scanned block on every refresh, and halves its range if
 * the RPC rejects a wide query.
 */
export function useHistory(vault: Address | undefined) {
  const client = usePublicClient({ chainId: CHAIN_ID })

  return useQuery({
    queryKey: ['tillguard-history', vault],
    enabled: Boolean(vault && client && DEPLOY_BLOCK !== undefined),
    refetchInterval: 10_000,
    queryFn: async (): Promise<ActivityItem[]> => {
      if (!vault || !client || DEPLOY_BLOCK === undefined) return []
      const cached = readCache(vault)
      const items = cached ? [...cached.items] : []
      const head = await client.getBlockNumber()
      let from = cached ? cached.lastBlock + 1n : DEPLOY_BLOCK
      let step = head >= from ? head - from + 1n : 1n
      const fresh: ActivityItem[] = []
      const timestamps = new Map<bigint, number>()

      while (from <= head) {
        const to = from + step - 1n > head ? head : from + step - 1n
        try {
          const logs = await client.getContractEvents({
            address: vault,
            abi: TillGuardVaultAbi,
            fromBlock: from,
            toBlock: to,
          })
          for (const log of logs) {
            if (log.blockNumber === null || log.logIndex === null || log.transactionHash === null) continue
            const base = {
              id: `${log.transactionHash}-${log.logIndex}`,
              blockNumber: log.blockNumber,
              logIndex: log.logIndex,
              txHash: log.transactionHash,
              timestamp: 0,
            }
            const args = log.args as Record<string, unknown>
            if (log.eventName === 'Spent') {
              fresh.push({
                ...base,
                kind: 'spent',
                spender: args.spender as Address,
                to: args.to as Address,
                amount: args.amount as bigint,
                day: args.day as bigint,
                memo: args.memo as string,
              })
            } else if (log.eventName === 'Deposited') {
              fresh.push({ ...base, kind: 'deposit', from: args.from as Address, amount: args.amount as bigint })
            } else if (log.eventName === 'DailyLimitUpdated') {
              fresh.push({
                ...base,
                kind: 'limit',
                oldLimit: args.oldLimit as bigint,
                newLimit: args.newLimit as bigint,
              })
            } else if (log.eventName === 'OperatorUpdated') {
              fresh.push({ ...base, kind: 'staff', operator: args.operator as Address, allowed: args.allowed as boolean })
            }
          }
          from = to + 1n
        } catch (err) {
          if (step <= 500n) throw err
          step = step / 2n
        }
      }

      const blocks = [...new Set(fresh.map((i) => i.blockNumber))]
      await Promise.all(
        blocks.map(async (blockNumber) => {
          const block = await client.getBlock({ blockNumber })
          timestamps.set(blockNumber, Number(block.timestamp))
        }),
      )
      for (const item of fresh) item.timestamp = timestamps.get(item.blockNumber) ?? 0

      const all = [...items, ...fresh].sort((a, b) =>
        a.blockNumber === b.blockNumber ? a.logIndex - b.logIndex : a.blockNumber < b.blockNumber ? -1 : 1,
      )
      writeCache(vault, { lastBlock: head, items: all })
      return all
    },
  })
}

/** Staff addresses currently authorised, derived from the event log. */
export function activeStaff(items: ActivityItem[] | undefined): Address[] {
  const state = new Map<string, { addr: Address; allowed: boolean }>()
  for (const item of items ?? []) {
    if (item.kind === 'staff') state.set(item.operator.toLowerCase(), { addr: item.operator, allowed: item.allowed })
  }
  return [...state.values()].filter((s) => s.allowed).map((s) => s.addr)
}
