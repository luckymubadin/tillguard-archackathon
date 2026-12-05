import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { Loader2 } from 'lucide-react'
import { cn } from '@/lib/tillguard'

export function Card({
  children,
  className,
  title,
  subtitle,
  action,
}: {
  children: ReactNode
  className?: string
  title?: string
  subtitle?: string
  action?: ReactNode
}) {
  return (
    <section
      className={cn(
        'rounded-3xl border border-white/[0.06] bg-char-900/80 p-5 shadow-[0_1px_0_rgba(255,255,255,0.04)_inset,0_24px_48px_-24px_rgba(0,0,0,0.6)] backdrop-blur sm:p-6',
        className,
      )}
    >
      {(title || action) && (
        <header className="mb-4 flex items-start justify-between gap-3">
          <div>
            {title && <h2 className="font-display text-base font-semibold tracking-tight text-zinc-100">{title}</h2>}
            {subtitle && <p className="mt-0.5 text-sm text-zinc-500 text-pretty">{subtitle}</p>}
          </div>
          {action}
        </header>
      )}
      {children}
    </section>
  )
}

type Variant = 'primary' | 'ghost' | 'danger'

export function Button({
  variant = 'primary',
  loading,
  className,
  children,
  disabled,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; loading?: boolean }) {
  return (
    <button
      {...rest}
      disabled={disabled || loading}
      className={cn(
        'inline-flex min-h-[44px] items-center justify-center gap-2 rounded-2xl px-5 text-sm font-semibold transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50',
        variant === 'primary' && 'bg-ember-500 text-char-950 hover:bg-ember-400 shadow-[0_8px_24px_-8px_rgba(255,122,26,0.55)]',
        variant === 'ghost' && 'border border-white/10 bg-white/[0.03] text-zinc-200 hover:bg-white/[0.07]',
        variant === 'danger' && 'border border-red-500/30 bg-red-500/10 text-red-300 hover:bg-red-500/20',
        className,
      )}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
      {children}
    </button>
  )
}

export function Label({ children, htmlFor }: { children: ReactNode; htmlFor?: string }) {
  return (
    <label htmlFor={htmlFor} className="mb-1.5 block text-[11px] font-medium uppercase tracking-[0.08em] text-zinc-500">
      {children}
    </label>
  )
}

export const inputClass =
  'min-h-[44px] w-full rounded-2xl border border-white/[0.08] bg-char-950/70 px-4 text-sm text-zinc-100 outline-none transition placeholder:text-zinc-600 focus:border-ember-500/60 focus:ring-2 focus:ring-ember-500/20'

export function Notice({ tone = 'info', children }: { tone?: 'info' | 'warn' | 'error' | 'ok'; children: ReactNode }) {
  return (
    <div
      role={tone === 'error' ? 'alert' : undefined}
      className={cn(
        'rounded-2xl border px-4 py-3 text-sm text-pretty',
        tone === 'info' && 'border-white/10 bg-white/[0.03] text-zinc-400',
        tone === 'warn' && 'border-ember-500/25 bg-ember-500/[0.07] text-ember-300',
        tone === 'error' && 'border-red-500/25 bg-red-500/[0.08] text-red-300',
        tone === 'ok' && 'border-emerald-500/25 bg-emerald-500/[0.08] text-emerald-300',
      )}
    >
      {children}
    </div>
  )
}

export function Pill({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'neutral' | 'ember' | 'green' | 'red' }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium tracking-wide',
        tone === 'neutral' && 'bg-white/[0.06] text-zinc-400',
        tone === 'ember' && 'bg-ember-500/15 text-ember-300',
        tone === 'green' && 'bg-emerald-500/15 text-emerald-300',
        tone === 'red' && 'bg-red-500/15 text-red-300',
      )}
    >
      {children}
    </span>
  )
}
