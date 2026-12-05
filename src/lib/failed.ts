import { useCallback, useState } from 'react'

/**
 * Rejected payment attempts never reach the chain (the wallet or the vault stops them
 * before they are mined), so there is nothing onchain to read. They are kept in this
 * browser only and labelled as such in the UI.
 */
export type FailedAttempt = {
  id: string
  timestamp: number // seconds
  to: string
  amount: string // raw USDC base units
  memo: string
  reason: string
  txHash?: string
}

const key = (vault: string) => `tillguard:failed:${vault.toLowerCase()}`

function load(vault: string): FailedAttempt[] {
  try {
    const raw = localStorage.getItem(key(vault))
    return raw ? (JSON.parse(raw) as FailedAttempt[]) : []
  } catch {
    return []
  }
}

export function useFailedAttempts(vault: string | undefined) {
  // The dashboard is keyed by vault address, so the initial read is always for the right vault.
  const [items, setItems] = useState<FailedAttempt[]>(() => (vault ? load(vault) : []))

  const add = useCallback(
    (entry: Omit<FailedAttempt, 'id' | 'timestamp'>) => {
      if (!vault) return
      const next: FailedAttempt = {
        ...entry,
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        timestamp: Math.floor(Date.now() / 1000),
      }
      setItems((prev) => {
        const merged = [next, ...prev].slice(0, 200)
        try {
          localStorage.setItem(key(vault), JSON.stringify(merged))
        } catch {
          /* storage full or unavailable: keep in memory only */
        }
        return merged
      })
    },
    [vault],
  )

  return { failed: items, addFailed: add }
}
