// Small shared building blocks. Big tap targets (≥ 48px), 16px+ inputs for iPhone.
import { useId, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { Link } from 'react-router'
import { centsToInput, parseDollars } from '../lib/money.ts'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger'

const variants: Record<Variant, string> = {
  primary: 'bg-pine-600 text-white shadow-sm active:bg-pine-700 disabled:bg-sand-300 disabled:text-ink-soft disabled:shadow-none',
  secondary: 'bg-white text-ink ring-1 ring-sand-300 active:bg-sand-200 disabled:text-ink-soft',
  ghost: 'bg-transparent text-pine-600 active:bg-pine-50 disabled:text-ink-soft',
  danger: 'bg-white text-rust ring-1 ring-rust/30 active:bg-rust-soft',
}

export function Button({
  variant = 'primary',
  block,
  className = '',
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; block?: boolean }) {
  return (
    <button
      type="button"
      {...rest}
      className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl px-5 text-[17px] font-semibold transition-colors disabled:cursor-not-allowed ${
        block ? 'w-full' : ''
      } ${variants[variant]} ${className}`}
    />
  )
}

export function Page({ children, back, wide }: { children: ReactNode; back?: { to: string; label: string }; wide?: boolean }) {
  return (
    <div className={`mx-auto min-h-dvh w-full ${wide ? 'max-w-2xl' : 'max-w-lg'} px-4 pt-[max(env(safe-area-inset-top),12px)] pb-32`}>
      <header className="flex h-14 items-center justify-between">
        {back ? (
          <Link to={back.to} className="-ml-2 flex min-h-12 items-center gap-1 rounded-xl px-2 text-[16px] font-medium text-pine-600">
            <span aria-hidden>‹</span> {back.label}
          </Link>
        ) : (
          <span />
        )}
        <Link to="/" className="flex items-center gap-2 text-[19px] font-extrabold tracking-tight text-pine-700" aria-label="Bunk home">
          <BunkMark /> Bunk
        </Link>
      </header>
      {children}
    </div>
  )
}

export function BunkMark({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden>
      <rect width="64" height="64" rx="14" fill="#1f5c4a" />
      <path
        d="M14 44V22m0 12h36v10M14 34v-4a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4v4"
        fill="none"
        stroke="#f7f4ee"
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-3xl bg-white p-4 shadow-[0_1px_2px_rgba(29,43,39,0.06)] ring-1 ring-sand-200 ${className}`}>{children}</div>
}

export function TextField({
  label,
  value,
  onChange,
  placeholder,
  hideLabel,
  autoFocus,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  placeholder?: string
  hideLabel?: boolean
  autoFocus?: boolean
}) {
  const id = useId()
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className={hideLabel ? 'sr-only' : 'text-[14px] font-semibold text-ink-soft'}>
        {label}
      </label>
      <input
        id={id}
        value={value}
        autoFocus={autoFocus}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="min-h-12 w-full rounded-xl bg-sand-50 px-3.5 text-[17px] ring-1 ring-sand-300 outline-none placeholder:text-ink-soft/60 focus:bg-white focus:ring-2 focus:ring-pine-500"
      />
    </div>
  )
}

/** Dollar input. Keeps its own text while typing; reports cents (or null when empty/invalid). */
export function MoneyField({
  label,
  cents,
  onChange,
  hint,
  big,
  placeholder = '0',
  hideLabel,
}: {
  label: string
  cents: number | null | undefined
  onChange: (cents: number | null) => void
  hint?: ReactNode
  big?: boolean
  placeholder?: string
  hideLabel?: boolean
}) {
  const id = useId()
  const [text, setText] = useState(() => centsToInput(cents))
  const parsed = parseDollars(text)
  const invalid = text.trim() !== '' && parsed === null
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className={hideLabel ? 'sr-only' : 'text-[14px] font-semibold text-ink-soft'}>
        {label}
      </label>
      <div
        className={`flex items-center rounded-xl bg-sand-50 ring-1 focus-within:bg-white focus-within:ring-2 ${
          invalid ? 'ring-rust focus-within:ring-rust' : 'ring-sand-300 focus-within:ring-pine-500'
        }`}
      >
        <span className={`pl-3.5 font-semibold text-ink-soft ${big ? 'text-[22px]' : 'text-[17px]'}`}>$</span>
        <input
          id={id}
          inputMode="decimal"
          enterKeyHint="next"
          autoComplete="off"
          value={text}
          placeholder={placeholder}
          onChange={(e) => {
            setText(e.target.value)
            onChange(parseDollars(e.target.value))
          }}
          onBlur={() => {
            if (parsed !== null) setText(centsToInput(parsed))
          }}
          className={`tabular w-full bg-transparent px-1.5 outline-none placeholder:text-ink-soft/50 ${
            big ? 'min-h-14 text-[24px] font-bold' : 'min-h-12 text-[17px]'
          }`}
        />
      </div>
      {invalid ? <p className="text-[14px] text-rust">Numbers only, like 1,200 or 562.50</p> : hint ? <div className="text-[14px] text-ink-soft">{hint}</div> : null}
    </div>
  )
}

export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex min-h-12 items-center gap-3 rounded-xl pr-2 text-left text-[16px] font-medium"
    >
      <span className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${checked ? 'bg-pine-600' : 'bg-sand-300'}`}>
        <span
          className={`absolute top-0.5 left-0.5 h-6 w-6 rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-5' : ''}`}
        />
      </span>
      {label}
    </button>
  )
}

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
}: {
  value: T
  onChange: (v: T) => void
  options: { value: T; title: string; sub: string }[]
  label: string
}) {
  return (
    <div role="radiogroup" aria-label={label} className="grid grid-cols-2 gap-2">
      {options.map((o) => {
        const on = o.value === value
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.value)}
            className={`flex min-h-12 flex-col items-start rounded-2xl p-3 text-left ring-1 transition-colors ${
              on ? 'bg-pine-50 ring-2 ring-pine-600' : 'bg-white ring-sand-300'
            }`}
          >
            <span className={`text-[16px] font-bold ${on ? 'text-pine-700' : 'text-ink'}`}>{o.title}</span>
            <span className="text-[13px] leading-snug text-ink-soft">{o.sub}</span>
          </button>
        )
      })}
    </div>
  )
}

export function Notice({ tone = 'info', children }: { tone?: 'info' | 'warn' | 'bad'; children: ReactNode }) {
  const tones = {
    info: 'bg-pine-50 text-pine-700 ring-pine-100',
    warn: 'bg-amber-soft text-amber-ink ring-amber-ink/15',
    bad: 'bg-rust-soft text-rust ring-rust/20',
  }
  return <div className={`rounded-2xl p-3.5 text-[15px] leading-snug ring-1 ${tones[tone]}`}>{children}</div>
}

/** Fixed bottom bar for the main action, clear of the iPhone home indicator. */
export function BottomBar({ children }: { children: ReactNode }) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-20 border-t border-sand-200 bg-sand-100/95 backdrop-blur">
      <div className="mx-auto flex w-full max-w-lg flex-col gap-2 px-4 pt-3 pb-[max(env(safe-area-inset-bottom),12px)]">{children}</div>
    </div>
  )
}

export function SpacePhoto({ src, name, className = '' }: { src?: string; name: string; className?: string }) {
  if (src) return <img src={src} alt={name} className={`object-cover ${className}`} />
  return (
    <div className={`flex items-center justify-center bg-pine-50 text-pine-600 ${className}`} aria-hidden>
      <svg width="40%" height="40%" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 18V7m0 7h18v4M3 14v-2a2 2 0 0 1 2-2h5a2 2 0 0 1 2 2v2" />
      </svg>
    </div>
  )
}
