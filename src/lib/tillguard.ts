import { arcTestnet } from 'viem/chains'
import {
  BaseError,
  ContractFunctionRevertedError,
  UnauthorizedProviderError,
  UserRejectedRequestError,
  type Address,
} from 'viem'
import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'
import { getUsdc } from '@/onchain-facts'
import { Amount, usdcDecimalsFor } from '@/onchain-money'

export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs))

export const CHAIN_ID = arcTestnet.id

const factoryEnv = import.meta.env.VITE_TILLGUARD_FACTORY as string | undefined
const deployBlockEnv = import.meta.env.VITE_TILLGUARD_DEPLOY_BLOCK as string | undefined

export const FACTORY_ADDRESS = factoryEnv as Address | undefined
export const DEPLOY_BLOCK = deployBlockEnv ? BigInt(deployBlockEnv) : undefined

const usdcFact = getUsdc(CHAIN_ID)
if (!usdcFact) throw new Error('USDC is not registered for Arc Testnet')
export const USDC_ADDRESS = usdcFact.address as Address

export const SECONDS_PER_DAY = 86_400

/** Group digits of a USDC raw amount, e.g. 1234500000n -> "1,234.50". */
export function money(raw: bigint, fractionDigits = 2): string {
  const fixed = Amount.fromRaw(raw, usdcDecimalsFor(CHAIN_ID)).toFixed(fractionDigits)
  const [whole, frac] = fixed.split('.')
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return frac ? `${grouped}.${frac}` : grouped
}

export function shortAddress(addr: string): string {
  return `${addr.slice(0, 6)}...${addr.slice(-4)}`
}

export function formatOffset(seconds: number): string {
  const sign = seconds >= 0 ? '+' : '-'
  const abs = Math.abs(seconds)
  const h = Math.floor(abs / 3600)
  const m = Math.floor((abs % 3600) / 60)
  return `UTC${sign}${h}${m ? `:${String(m).padStart(2, '0')}` : ''}`
}

export function browserOffsetSeconds(): number {
  return -new Date().getTimezoneOffset() * 60
}

export function formatCountdown(totalSeconds: number): string {
  const s = Math.max(0, totalSeconds)
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  return [h, m, sec].map((n) => String(n).padStart(2, '0')).join(':')
}

export type DescribedError = { message: string; cancelled: boolean; rejectedByVault: boolean }

/** Turns wallet / RPC / revert errors into plain language. */
export function describeError(err: unknown): DescribedError {
  if (err instanceof BaseError) {
    if (err.walk((e) => e instanceof UserRejectedRequestError)) {
      return { message: 'Transaction cancelled in your wallet.', cancelled: true, rejectedByVault: false }
    }
    if (err.walk((e) => e instanceof UnauthorizedProviderError)) {
      return {
        message:
          'Your wallet has not authorized this site for this account on Arc Testnet. Approve the connection prompt, or open your wallet\'s connected-sites settings and allow Arc Testnet for this account.',
        cancelled: false,
        rejectedByVault: false,
      }
    }
    const revert = err.walk((e) => e instanceof ContractFunctionRevertedError)
    if (revert instanceof ContractFunctionRevertedError) {
      const name = revert.data?.errorName
      const args = revert.data?.args
      switch (name) {
        case 'ExceedsDailyAllowance': {
          const remaining = typeof args?.[1] === 'bigint' ? args[1] : 0n
          return {
            message: `Rejected by the vault: this payment is above today's remaining allowance (${money(remaining)} USDC left).`,
            cancelled: false,
            rejectedByVault: true,
          }
        }
        case 'NotAuthorized':
          return { message: 'Rejected: this wallet is not an owner or staff member of the vault.', cancelled: false, rejectedByVault: true }
        case 'InvalidRecipient':
          return { message: 'Rejected: that recipient address is not allowed.', cancelled: false, rejectedByVault: true }
        case 'ZeroAmount':
          return { message: 'Rejected: amount must be greater than zero.', cancelled: false, rejectedByVault: true }
        case 'MemoTooLong':
          return { message: 'Rejected: the note is too long (140 characters max).', cancelled: false, rejectedByVault: true }
        case 'OwnableUnauthorizedAccount':
          return { message: 'Only the vault owner can do that.', cancelled: false, rejectedByVault: true }
        default:
          return { message: revert.shortMessage || 'The transaction was rejected by the contract.', cancelled: false, rejectedByVault: true }
      }
    }
    const lower = err.shortMessage.toLowerCase()
    if (lower.includes('insufficient funds')) {
      return { message: 'Not enough USDC in your wallet to cover gas.', cancelled: false, rejectedByVault: false }
    }
    return { message: err.shortMessage, cancelled: false, rejectedByVault: false }
  }
  const msg = err instanceof Error ? err.message : 'Something went wrong.'
  if (msg.toLowerCase().includes('user rejected')) {
    return { message: 'Transaction cancelled in your wallet.', cancelled: true, rejectedByVault: false }
  }
  return { message: msg, cancelled: false, rejectedByVault: false }
}
